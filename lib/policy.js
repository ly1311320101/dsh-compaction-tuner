/**
 * Pure planning logic for the dsh-compaction-tuner plugin: validation, locating the
 * compaction-basic row inside an agent-preset definition, and the config rewrite
 * that sets `thresholdRatio` / `retainRatio` while preserving everything else
 * (including inert `{ __jsExpr }` loader-expression objects).
 *
 * Dependency-free so `node --test` can exercise it without the host module graph.
 */

/** Split a comma/space separated preset-id list; empty means every preset. */
export function parsePresetIds(text) {
  if (typeof text !== 'string') return []
  return text.split(/[,\s]+/).map(part => part.trim()).filter(Boolean)
}

/**
 * Engine defaults used by `@deepseek-ai/dsh-compaction-basic` since DSH 0.4.0-rc.1.
 *
 * The pressure trigger is `floor(min(W × thresholdRatio, W − headroomTokens))`:
 * the routed output reservation is no longer deducted from it, and the default
 * headroom dropped from 65536 to 32768 (DSH native thresholdRatio is 0.9).
 */
export const ENGINE_DEFAULT_HEADROOM_TOKENS = 32768

const isPositiveInteger = value => Number.isInteger(value) && value > 0

/**
 * Parse the stored model-rule table (`modelRulesText`) into normalized rules.
 * Unparseable text yields an empty table; malformed rows are skipped.
 * @param text - JSON array of `{ provider, model, triggerTokens, retainPercent? }`.
 * @returns normalized rules in table order, de-duplicated by provider+model.
 */
export function parseModelRules(text) {
  if (typeof text !== 'string' || text.trim() === '') return []
  let raw
  try {
    raw = JSON.parse(text)
  } catch {
    return []
  }
  if (!Array.isArray(raw)) return []
  const rules = []
  const seen = new Set()
  for (const item of raw) {
    if (item === null || typeof item !== 'object') continue
    const provider = typeof item.provider === 'string' ? item.provider.trim() : ''
    const model = typeof item.model === 'string' ? item.model.trim() : ''
    if (provider === '' || model === '') continue
    if (!isPositiveInteger(item.triggerTokens)) continue
    let retainPercent
    if (item.retainPercent !== undefined && item.retainPercent !== null) {
      if (typeof item.retainPercent !== 'number' || !Number.isFinite(item.retainPercent)) continue
      retainPercent = item.retainPercent
    }
    const key = `${provider}\u0000${model}`
    if (seen.has(key)) continue
    seen.add(key)
    rules.push({
      provider,
      model,
      triggerTokens: item.triggerTokens,
      ...retainPercent === undefined ? {} : { retainPercent },
    })
  }
  return rules
}

/**
 * Strict variant of {@link parseModelRules}: rejects the whole table instead
 * of silently dropping malformed or duplicate rows. The host uses this before
 * writing so a corrupted setting never looks like an empty rule table and
 * removes working policies.
 * @param text - JSON array of rules, as stored in `modelRulesText`.
 * @returns normalized rules plus the first validation error, when any.
 */
export function parseModelRulesStrict(text) {
  if (typeof text !== 'string' || text.trim() === '') return { rules: [], error: undefined }
  let raw
  try {
    raw = JSON.parse(text)
  } catch {
    return { rules: [], error: '固定规则不是有效的 JSON' }
  }
  if (!Array.isArray(raw)) return { rules: [], error: '固定规则必须是数组' }
  const rules = []
  const seen = new Set()
  for (const [index, item] of raw.entries()) {
    const where = `第 ${index + 1} 条规则`
    if (item === null || typeof item !== 'object') return { rules: [], error: `${where}格式无效` }
    const provider = typeof item.provider === 'string' ? item.provider.trim() : ''
    const model = typeof item.model === 'string' ? item.model.trim() : ''
    if (provider === '' || model === '') return { rules: [], error: `${where}缺少服务商或模型 id` }
    if (item.triggerTokens !== null && item.triggerTokens !== undefined && !isPositiveInteger(item.triggerTokens)) {
      return { rules: [], error: `${where}的触发 token 必须是正整数` }
    }
    let retainPercent
    if (item.retainPercent !== undefined && item.retainPercent !== null) {
      if (typeof item.retainPercent !== 'number' || !Number.isFinite(item.retainPercent)
        || item.retainPercent < 4 || item.retainPercent > 40) {
        return { rules: [], error: `${where}的保留比例要在 4–40% 之间` }
      }
      retainPercent = item.retainPercent
    }
    // A null trigger is a row the user ticked but has not filled yet; keep it
    // in the UI table but do not turn it into a model policy.
    if (!isPositiveInteger(item.triggerTokens)) continue
    const key = `${provider}\u0000${model}`
    if (seen.has(key)) return { rules: [], error: `${where}重复：${provider}/${model}` }
    seen.add(key)
    rules.push({
      provider,
      model,
      triggerTokens: item.triggerTokens,
      ...retainPercent === undefined ? {} : { retainPercent },
    })
  }
  return { rules, error: undefined }
}

/**
 * Convert one fixed-token rule into a `compaction-basic` model policy.
 * The ratio is nudged by +0.5/W so `floor(W * ratio)` reproduces the typed
 * token count exactly, unless the engine's capacity cap is lower; in that case
 * the result reports the effective trigger and marks the policy `clamped`.
 *
 * DSH 0.4.0-rc.1 changed the engine formula to `floor(min(W × ratio, W − headroom))`:
 * the routed output reservation no longer lowers the pressure trigger. It is
 * still needed here because the verbatim tail (`retainTail: true`) is sized from
 * `(W − reservedCompletionTokens) × retainRatio`.
 * @param rule - normalized `{ provider, model, triggerTokens, retainPercent? }`.
 * @param contextWindow - adapter-owned window for the exact route.
 * @param globalRetainRatio - inherited retention when the rule omits its own.
 * @param reservedCompletionTokens - output tokens the routed request reserves;
 *   used only for the `retainTail` verbatim-tail budget.
 * @param headroomTokens - engine headroom below the pressure budget.
 * @returns `{ policy, effectiveTriggerTokens, capTokens, clamped, retainTokens }` on success,
 *   or `{ error }` when the backend would reject the policy.
 */
export function buildModelPolicy(
  rule,
  contextWindow,
  globalRetainRatio,
  reservedCompletionTokens = 0,
  headroomTokens = ENGINE_DEFAULT_HEADROOM_TOKENS,
) {
  if (!isPositiveInteger(contextWindow)) return { error: '模型没有声明窗口，无法换算' }
  if (!isPositiveInteger(rule.triggerTokens)) return { error: '触发 token 必须是正整数' }
  if (rule.triggerTokens >= contextWindow) return { error: '触发 token 必须小于模型窗口' }
  const thresholdRatio = (rule.triggerTokens + 0.5) / contextWindow
  if (!(thresholdRatio > 0 && thresholdRatio <= 1)) return { error: '换算后的触发比例无效' }
  const reserved = Number.isInteger(reservedCompletionTokens) && reservedCompletionTokens >= 0
    ? reservedCompletionTokens
    : 0
  // Pressure trigger (DSH 0.4.0-rc.1): output reservation is not deducted.
  const capTokens = contextWindow - headroomTokens
  if (capTokens <= 0) return { error: '模型窗口扣除压缩余量后没有可用空间' }
  // Verbatim tail (retainTail: true) is still sized from the message budget.
  const messageBudget = contextWindow - reserved
  if (messageBudget <= 0) return { error: '模型窗口扣除输出预留后没有可用空间' }
  const hasOwnRetain = rule.retainPercent !== undefined
  const retainRatio = hasOwnRetain ? rule.retainPercent / 100 : globalRetainRatio
  if (!(retainRatio > 0 && retainRatio < thresholdRatio)) {
    return { error: hasOwnRetain ? '该模型的保留比例必须小于触发比例' : '全局保留比例大于该模型的触发比例，请单独填写该模型的保留比例' }
  }
  const thresholdTokens = Math.floor(Math.min(contextWindow * thresholdRatio, capTokens))
  const retainTokens = Math.floor(messageBudget * retainRatio)
  if (retainTokens >= thresholdTokens) {
    return {
      error: hasOwnRetain
        ? '该模型的保留比例过大：按窗口计算的保留量不小于触发点'
        : '全局保留比例相对于该模型的实际触发点过大，请单独填写该模型的保留比例',
    }
  }
  return {
    policy: {
      provider: rule.provider,
      model: rule.model,
      thresholdRatio,
      ...hasOwnRetain ? { retainRatio } : {},
    },
    effectiveTriggerTokens: thresholdTokens,
    capTokens,
    clamped: thresholdTokens < rule.triggerTokens,
    retainTokens,
  }
}

/** Whether two model-policy lists carry the same plugin-managed entries. */
function samePolicies(existing, desired) {
  const left = Array.isArray(existing) ? existing : []
  if (left.length !== desired.length) return false
  for (let index = 0; index < desired.length; index += 1) {
    const a = left[index]
    const b = desired[index]
    if (a === null || typeof a !== 'object') return false
    if (a.provider !== b.provider || a.model !== b.model) return false
    if (!approx(a.thresholdRatio, b.thresholdRatio)) return false
    if (b.retainRatio === undefined) {
      if (a.retainRatio !== undefined) return false
    } else if (!approx(a.retainRatio, b.retainRatio)) {
      return false
    }
    if (b.retainTokens === undefined && a.retainTokens !== undefined) return false
  }
  return true
}

/**
 * Validate the two user-facing percentages.
 * @param thresholdPercent - auto-compaction trigger as a percentage of the window.
 * @param retainPercent - retained tail as a percentage of the window.
 * @returns an error message, or undefined when the pair is usable.
 */
export function validateRatios(thresholdPercent, retainPercent) {
  if (!Number.isFinite(thresholdPercent)) return '触发阈值必须是数字'
  if (!Number.isFinite(retainPercent)) return '保留比例必须是数字'
  if (thresholdPercent < 30 || thresholdPercent > 95) return '触发阈值要在 30–95% 之间'
  if (retainPercent < 4 || retainPercent > 40) return '保留比例要在 4–40% 之间'
  if (retainPercent >= thresholdPercent) return '保留比例必须小于触发阈值'
  return undefined
}

/**
 * Find the compaction-basic row inside one preset definition's plugin list.
 * @param plugins - the `config.plugins` array of an `@deepseek-ai/dsh-agent-preset` row.
 * @returns the owning group, its rows, and the compaction-basic row; undefined when absent.
 */
export function compactionBasicRow(plugins) {
  if (!Array.isArray(plugins)) return undefined
  for (const group of plugins) {
    if (!group || group.id !== 'compaction' || !Array.isArray(group.config)) continue
    const basic = group.config.find(
      row => row && (row.name === '@deepseek-ai/dsh-compaction-basic' || row.id === 'compaction-basic'),
    )
    if (basic !== undefined) return { group, rows: group.config, basic }
  }
  return undefined
}

/**
 * Whether a preset definition mounts compaction-basic at all.
 * @param definition - the row's complete config `{ id, plugins, ... }`.
 */
export function hasCompaction(definition) {
  return compactionBasicRow(definition?.plugins) !== undefined
}

const approx = (left, right) => typeof left === 'number' && Math.abs(left - right) < 1e-9

/**
 * Whether a definition already carries exactly the desired ratios and model
 * policies. A definition without compaction-basic counts as matching.
 * @param definition - preset definition.
 * @param thresholdPercent - global trigger percentage.
 * @param retainPercent - global retention percentage.
 * @param policies - plugin-managed `modelPolicies` entries; empty means none.
 */
export function matchesRatios(definition, thresholdPercent, retainPercent, policies = []) {
  const found = compactionBasicRow(definition?.plugins)
  if (found === undefined) return true
  const config = found.basic.config ?? {}
  return approx(config.thresholdRatio, thresholdPercent / 100)
    && approx(config.retainRatio, retainPercent / 100)
    // DSH 0.4.0-rc.1: retainRatio only takes effect with retainTail: true;
    // without it the engine quotes recent dialogue instead of keeping a tail.
    && config.retainTail === true
    && config.retainTokens === undefined
    && config.compactionRetries === undefined
    && samePolicies(config.modelPolicies, policies)
}

/**
 * Return a deep copy of the definition whose compaction-basic row carries the
 * desired ratios and plugin-managed `modelPolicies`. Other plugins, sibling
 * keys, and `{ __jsExpr }` nodes are kept; an empty table removes any previous
 * `modelPolicies` so the global percentages apply again.
 * @throws when the definition does not mount compaction-basic.
 */
export function withRatios(definition, thresholdPercent, retainPercent, policies = []) {
  if (!hasCompaction(definition)) throw new Error('definition does not mount compaction-basic')
  const next = structuredClone(definition)
  const found = compactionBasicRow(next.plugins)
  const config = {
    ...(found.basic.config ?? {}),
    thresholdRatio: thresholdPercent / 100,
    retainRatio: retainPercent / 100,
    // DSH 0.4.0-rc.1: retainRatio / retainTokens are inert unless retainTail is true.
    retainTail: true,
  }
  // The engine rejects a config carrying both retainRatio and retainTokens,
  // and the plugin's retain percentage is the value it manages here.
  delete config.retainTokens
  // Removed from compaction-basic in DSH 0.4 (unknown keys reject the config).
  delete config.compactionRetries
  if (policies.length > 0) config.modelPolicies = structuredClone(policies)
  else delete config.modelPolicies
  found.basic.config = config
  return next
}

/**
 * Effective trigger tokens for one model window, mirroring compaction-basic since
 * DSH 0.4.0-rc.1: `floor(min(W * ratio, W - headroom))`.
 */
export function effectiveTriggerTokens(contextWindow, thresholdPercent, headroomTokens = ENGINE_DEFAULT_HEADROOM_TOKENS) {
  const budget = contextWindow - headroomTokens
  return Math.floor(Math.min((contextWindow * thresholdPercent) / 100, budget))
}
