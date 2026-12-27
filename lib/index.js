/**
 * dsh-compaction-tuner — host half.
 *
 * Owns volatile settings (global trigger/retain percentages, selected presets,
 * and fixed-token rules) and projects them onto every selected
 * `@deepseek-ai/dsh-agent-preset` row that mounts
 * `@deepseek-ai/dsh-compaction-basic`, using `configEditor.edit()`. A timer
 * reconcile loop is used because a settings write commits inside its own HMR
 * transaction, and an edit started from that transaction's listener is rejected
 * (HMR transactions cannot be nested).
 *
 * Uses plain Node timers rather than the Cordis `timer` service so the plugin
 * needs no extra injection, and never edits its own config from inside a tick
 * (which would reload its row and drop the timer).
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import z from '@deepseek-ai/schemastery'
import {
  ENGINE_LEGACY, ENGINE_MODERN, buildModelPolicy, compactionBasicRow, engineModeOf, hasCompaction,
  matchesRatios, parseModelRulesStrict, parsePresetIds, validateRatios, withRatios,
} from './policy.js'

/** The declaration row whose `config.plugins` we project onto. */
const PRESET_PLUGIN = '@deepseek-ai/dsh-agent-preset'
/** How often the host compares the settings with the preset rows. */
const RECONCILE_MS = 1500
/** Read-only rule resolution status for the settings page. */
const STATUS_PATH = '/plugins/dsh-compaction-tuner/status'
/** Cordis FiberState.ACTIVE; a failed/disabled row cannot be edited. */
const FIBER_STATE_ACTIVE = 2
/** Reuse a successful model resolution for this long unless an event invalidates it. */
const MODEL_CACHE_TTL_MS = 60_000
/** Retry sooner while at least one rule could not be resolved (adapter may still be starting). */
const MODEL_CACHE_RETRY_MS = 10_000

/** Find the running DSH release from the launcher env or the install tree. */
function discoverDshVersion() {
  const candidates = []
  const fromEnv = process.env.DSH_INSTALL_DIR
  if (typeof fromEnv === 'string' && fromEnv !== '') {
    candidates.push(join(fromEnv, 'package.json'))
  }
  // Walk up from the host entry point: .../node_modules/@deepseek-ai/dsh/package.json.
  const entry = process.argv[1]
  if (typeof entry === 'string' && entry !== '') {
    let dir = dirname(entry)
    for (let depth = 0; depth < 12; depth += 1) {
      candidates.push(join(dir, 'package.json'))
      candidates.push(join(dir, 'node_modules', '@deepseek-ai', 'dsh', 'package.json'))
      const parent = dirname(dir)
      if (parent === dir) break
      dir = parent
    }
  }
  for (const file of candidates) {
    try {
      const pkg = JSON.parse(readFileSync(file, 'utf8'))
      if (pkg?.name === '@deepseek-ai/dsh' && typeof pkg.version === 'string') return pkg.version
    } catch {}
  }
  return undefined
}

/**
 * Pick the compaction-basic engine family for the running DSH.
 * DSH 0.4+ exposes `profileContext.runtimeVersion`; older releases fall back to
 * the installed package version and finally to the 0.3-compatible config form.
 */
function detectEngine(ctx) {
  let runtimeVersion
  try {
    const fromContext = ctx.get?.('profileContext')?.runtimeVersion
    if (typeof fromContext === 'string' && fromContext.trim() !== '') runtimeVersion = fromContext.trim()
  } catch {}
  if (runtimeVersion === undefined) runtimeVersion = discoverDshVersion()
  const mode = engineModeOf(runtimeVersion)
  return { mode: mode ?? ENGINE_LEGACY, runtimeVersion }
}

export const name = 'compaction-tuner'

export const Config = z.object({
  /** Auto-compaction trigger as a percentage of each model's context window. */
  thresholdPercent: z.number().default(80).volatile(),
  /** Recent context kept verbatim after a compaction, as a percentage of the window. */
  retainPercent: z.number().default(16).volatile(),
  /** Comma/space separated preset ids to manage; blank means every preset that mounts compaction-basic. */
  presetsText: z.string().default('standard').volatile(),
  /** JSON array of fixed-token rules: `{ provider, model, triggerTokens, retainPercent? }`. */
  modelRulesText: z.string().default('[]').volatile(),
})

/** One warning per distinct message, so an unchanged bad rule does not spam every tick. */
const warned = new Set()
function warnOnce(ctx, message, seen = warned) {
  if (seen.has(message)) return
  seen.add(message)
  try {
    ctx.logger?.warn?.(`compaction-tuner: ${message}`)
  } catch {}
}

export function apply(ctx, config) {
  const state = {
    globalError: null,
    rules: [],
    editablePresets: null,
    updatedAt: null,
    engineMode: null,
    runtimeVersion: null,
    warned: new Set(),
    configKey: undefined,
    modelCache: null,
    disposed: false,
  }
  // An adapter or model-window change (including one made by another plugin,
  // such as a context-length switcher) must be seen before the cache TTL.
  if (typeof ctx.on === 'function') {
    const invalidate = () => { state.modelCache = null }
    for (const event of ['llm/adapters-updated', 'llm/models-updated', 'settings/document-updated']) {
      try {
        ctx.on(event, invalidate)
      } catch {}
    }
  }
  // Own settings page: suppress the schema-generated one so the entry renders once.
  ctx.inject(['settings'], (child) => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber))
  })

  let busy = false
  const tick = async () => {
    if (busy || state.disposed) return
    busy = true
    try {
      await reconcile(ctx, config, state)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      warnOnce(ctx, message, state.warned)
    } finally {
      busy = false
    }
  }

  // The browser half reads per-rule status from this read-only route. It uses
  // the web carrier's normal authentication; a deployment without a web server
  // (or a client that cannot reach it) simply shows no status.
  ctx.inject(['webServer'], (child) => {
    child.effect(() => child.webServer.register({
      kind: 'exact',
      path: STATUS_PATH,
      handler: (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' })
          res.end(JSON.stringify({ error: 'method not allowed' }))
          return
        }
        const body = JSON.stringify({
          globalError: state.globalError,
          rules: state.rules,
          editablePresets: state.editablePresets,
          engineMode: state.engineMode,
          runtimeVersion: state.runtimeVersion,
          updatedAt: state.updatedAt,
        })
        res.writeHead(200, {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
        })
        res.end(req.method === 'HEAD' ? undefined : body)
      },
    }), 'compaction-tuner: status route')
  })

  ctx.effect(() => {
    const start = () => {
      const timer = setInterval(() => { void tick() }, RECONCILE_MS)
      timer.unref?.()
      // The loader is still mounting rows while `apply` runs; start after a beat.
      const kick = setTimeout(() => { void tick() }, 500)
      kick.unref?.()
      return () => {
        state.disposed = true
        clearInterval(timer)
        clearTimeout(kick)
      }
    }
    // DSH 0.4 runs plugin reloads inside an HMR AsyncLocalStorage transaction.
    // Timers created in that context inherit it, and every later
    // configEditor.edit() then rejects with "HMR transactions cannot be nested".
    // Register the timers outside the transaction when HMR exposes its context.
    const executing = ctx.get?.('hmr')?.executing
    if (executing !== undefined && typeof executing.exit === 'function') return executing.exit(start)
    return start()
  }, 'compaction-tuner: reconcile timer')
}

/**
 * Compare the settings with every preset row and write the ones that differ.
 * @param ctx - owning context, used for services.
 * @param config - volatile config references.
 * @param state - optional live status/disposal state owned by `apply`.
 */
export async function reconcile(ctx, config, state) {
  const editor = ctx.get('configEditor')
  if (editor === undefined) return
  if (state?.disposed) return
  const engine = detectEngine(ctx)
  const mode = engine.mode
  if (state !== undefined) {
    state.engineMode = mode
    state.runtimeVersion = engine.runtimeVersion ?? null
  }
  // Resolve the warning set per call: a config change replaces `state.warned`
  // below, and warnings for the new configuration must not be suppressed by
  // the previous one's set.
  const warn = message => warnOnce(ctx, message, state?.warned ?? warned)
  const setStatus = (globalError, rules) => {
    if (state === undefined) return
    state.globalError = globalError
    state.rules = rules
    state.updatedAt = new Date().toISOString()
  }
  const isActiveEntry = (entry) => {
    if (entry.disabled === true) return false
    return entry.fiber !== undefined && entry.fiber.state === FIBER_STATE_ACTIVE
  }
  const allEntries = editor.entries()
  const presetEntries = allEntries.filter(entry => entry.options?.name === PRESET_PLUGIN
    && isActiveEntry(entry)
    && entry.options?.config !== undefined
    && hasCompaction(entry.options.config))
  if (state !== undefined) {
    state.editablePresets = [...new Set(presetEntries.map(entry => String(entry.options.config.id ?? entry.options.id)))]
  }

  const thresholdPercent = config.thresholdPercent.get()
  const retainPercent = config.retainPercent.get()
  const rulesText = typeof config.modelRulesText?.get === 'function' ? config.modelRulesText.get() : '[]'
  const configKey = [thresholdPercent, retainPercent, rulesText, config.presetsText.get()].join('\u0000')
  if (state !== undefined && state.configKey !== configKey) {
    // A changed setting is a fresh situation: a warning seen for the previous
    // configuration must be allowed to appear again for the new one.
    state.configKey = configKey
    state.warned = new Set()
  }
  const ratioError = validateRatios(thresholdPercent, retainPercent)
  if (ratioError !== undefined) {
    setStatus(ratioError, [])
    warn(`全局百分比无效：${ratioError}`)
    return
  }

  const parsed = parseModelRulesStrict(rulesText)
  if (parsed.error !== undefined) {
    setStatus(parsed.error, [])
    warn(`固定规则无效：${parsed.error}`)
    return
  }
  const cacheKey = `${mode}\u0000${retainPercent}\u0000${rulesText}`
  const cached = state?.modelCache
  let results
  if (cached !== undefined && cached !== null && cached.key === cacheKey && Date.now() < cached.expiresAt) {
    results = cached.results
  } else {
    results = await resolveModelPolicies(ctx, parsed.rules, retainPercent / 100, warn, mode)
    if (state?.disposed) return
    if (state !== undefined) {
      const retry = results.some(result => result.kind === 'unresolved')
      state.modelCache = {
        key: cacheKey,
        results,
        expiresAt: Date.now() + (retry ? MODEL_CACHE_RETRY_MS : MODEL_CACHE_TTL_MS),
      }
    }
  }
  setStatus(null, results.map(result => result.status))

  const wanted = parsePresetIds(config.presetsText.get())
  const rows = presetEntries.filter(entry => wanted.length === 0
      || wanted.includes(entry.options.id)
      || wanted.includes(entry.options.config?.id))

  for (const entry of rows) {
    if (state?.disposed) return
    const definition = entry.options?.config
    if (definition === undefined || !hasCompaction(definition)) continue
    const existing = compactionBasicRow(definition.plugins).basic.config?.modelPolicies
    const desired = desiredPolicies(results, existing, mode)
    if (matchesRatios(definition, thresholdPercent, retainPercent, desired, mode)) continue
    try {
      await editor.edit(entry, (current) => {
        const next = current ?? definition
        const currentPolicies = compactionBasicRow(next.plugins)?.basic.config?.modelPolicies
        return withRatios(next, thresholdPercent, retainPercent, desiredPolicies(results, currentPolicies, mode), mode)
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      warn(`${entry.options.id}: ${message}`)
    }
  }
}

/**
 * Build the desired `modelPolicies` for one preset. Rules that resolved to a
 * valid policy are rebuilt; a rule whose model could not be resolved right now
 * keeps the policy that was already written for it (a transient adapter or
 * startup failure must not silently erase a working fixed-token rule); a rule
 * the backend rejects is omitted. Policies not belonging to any current rule
 * are dropped, because this plugin owns the table.
 * @param results - per-rule resolution results in rule order.
 * @param existing - the preset's current `modelPolicies`, if any.
 * @param mode - engine family: `modern` (DSH 0.4+) or `legacy` (DSH 0.3).
 * @returns policies in rule order.
 */
function desiredPolicies(results, existing, mode = ENGINE_MODERN) {
  const legacy = mode === ENGINE_LEGACY
  const current = Array.isArray(existing) ? existing : []
  const desired = []
  for (const result of results) {
    if (result.kind === 'ok') {
      const previous = current.find(policy => policy !== null && typeof policy === 'object'
        && policy.provider === result.rule.provider && policy.model === result.rule.model)
      // Keep extra keys a user put on the matching policy (summarization model,
      // headroom, retries...), while the plugin owns trigger and retention.
      const merged = previous === undefined ? structuredClone(result.policy) : structuredClone(previous)
      Object.assign(merged, result.policy)
      if (!Object.hasOwn(result.policy, 'retainRatio')) delete merged.retainRatio
      delete merged.retainTokens
      // DSH 0.4: retainTail is the global retention form the plugin now owns;
      // an explicit per-model override would make the inherited retention inert.
      delete merged.retainTail
      // DSH 0.4 removed compactionRetries; unknown policy keys reject the config.
      // DSH 0.3 still accepts it, so preserve the user's value there.
      if (!legacy) delete merged.compactionRetries
      desired.push(merged)
      continue
    }
    if (result.kind === 'unresolved') {
      const kept = current.find(policy => policy !== null && typeof policy === 'object'
        && policy.provider === result.rule.provider && policy.model === result.rule.model)
      if (kept !== undefined) {
        const keptPolicy = structuredClone(kept)
        delete keptPolicy.retainTail
        if (!legacy) delete keptPolicy.compactionRetries
        desired.push(keptPolicy)
      }
    }
  }
  return desired
}

/**
 * Resolve fixed-token rules against each route's current adapter-declared
 * context window. One rule failing or having no window does not stop others.
 * @param ctx - owning context, used for the `llm` service.
 * @param rules - normalized rules from `modelRulesText`.
 * @param globalRetainRatio - inherited retention for rules without their own.
 * @param warn - deduplicated warning sink.
 * @param mode - engine family: `modern` (DSH 0.4+) or `legacy` (DSH 0.3).
 * @returns per-rule results: `{ rule, kind, policy?, status }`, in rule order.
 */
async function resolveModelPolicies(ctx, rules, globalRetainRatio, warn, mode = ENGINE_MODERN) {
  const results = []
  if (rules.length === 0) return results
  const llm = ctx.get('llm')
  for (const rule of rules) {
    const label = `${rule.provider}/${rule.model}`
    const baseStatus = { provider: rule.provider, model: rule.model, triggerTokens: rule.triggerTokens }
    if (llm === undefined || typeof llm.resolveModelInfo !== 'function') {
      const message = 'llm 服务不可用，固定规则暂未生效'
      warn(message)
      results.push({ rule, kind: 'unresolved', status: { ...baseStatus, status: 'unresolved', message } })
      continue
    }
    try {
      const info = await llm.resolveModelInfo(rule.provider, rule.model)
      const window = info?.context?.contextWindow
      if (!Number.isInteger(window) || window <= 0) {
        const message = '模型没有声明有效窗口，固定规则暂未生效'
        warn(`${label}: ${message}`)
        results.push({ rule, kind: 'unresolved', status: { ...baseStatus, status: 'unresolved', message } })
        continue
      }
      const reserved = Number.isInteger(info?.defaultMaxTokens) && info.defaultMaxTokens >= 0
        ? info.defaultMaxTokens
        : 0
      const built = buildModelPolicy(rule, window, globalRetainRatio, reserved, undefined, mode)
      if (built.error !== undefined) {
        warn(`${label}: ${built.error}`)
        results.push({
          rule,
          kind: 'invalid',
          status: {
            ...baseStatus,
            status: 'invalid',
            message: built.error,
            contextWindow: window,
            reservedCompletionTokens: reserved,
          },
        })
        continue
      }
      const message = built.clamped
        ? `超过引擎上限，实际在约 ${built.effectiveTriggerTokens} token 触发`
        : ''
      if (built.clamped) warn(`${label}: ${message}`)
      results.push({
        rule,
        kind: 'ok',
        policy: built.policy,
        status: {
          ...baseStatus,
          status: built.clamped ? 'clamped' : 'ok',
          message,
          contextWindow: window,
          reservedCompletionTokens: reserved,
          effectiveTriggerTokens: built.effectiveTriggerTokens,
          capTokens: built.capTokens,
        },
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      warn(`${label}: ${message}`)
      results.push({
        rule,
        kind: 'unresolved',
        status: { ...baseStatus, status: 'unresolved', message },
      })
    }
  }
  return results
}
