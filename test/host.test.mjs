import assert from 'node:assert/strict'
import { AsyncLocalStorage } from 'node:async_hooks'
import test from 'node:test'

const INSTALLED = new URL('../lib/index.js', import.meta.url).href
const { reconcile } = await import(INSTALLED)

/** Build one preset entry shaped like a live Loader row. */
function presetEntry(id) {
  return {
    disabled: false,
    fiber: { state: 2 },
    options: {
      id,
      name: '@deepseek-ai/dsh-agent-preset',
      config: {
        id: id.replace('preset-', ''),
        order: 1,
        plugins: [
          { id: 'persona', name: '@deepseek-ai/dsh-persona' },
          {
            id: 'compaction',
            name: 'cordis:group',
            group: true,
            config: [
              { id: 'compaction-basic', name: '@deepseek-ai/dsh-compaction-basic' },
              { id: 'command-compact', name: '@deepseek-ai/dsh-command-compact' },
            ],
          },
        ],
      },
    },
  }
}

function harness({
  threshold = 70, retain = 16, presetsText = 'standard', modelRulesText = '[]', entries, llm,
  runtimeVersion = '0.4.0-rc.1',
}) {
  const writes = []
  const warnings = []
  const own = { options: { id: 'compaction-ratio', name: 'dsh-compaction-tuner', config: {} } }
  const editor = {
    entries: () => entries,
    edit: async (entry, change) => {
      const next = typeof change === 'function' ? change(structuredClone(entry.options.config ?? {})) : change
      entry.options.config = next
      const basic = next.plugins.find(p => p.id === 'compaction').config.find(p => p.id === 'compaction-basic')
      writes.push({ id: entry.options.id, config: structuredClone(basic.config) })
    },
  }
  const ctx = {
    get: (name) => {
      if (name === 'configEditor') return editor
      if (name === 'llm') return llm
      if (name === 'profileContext') return runtimeVersion === undefined ? undefined : { runtimeVersion }
      return undefined
    },
    inject: () => {},
    fiber: { entry: own },
    logger: { warn: message => warnings.push(message) },
  }
  const config = {
    thresholdPercent: { get: () => threshold },
    retainPercent: { get: () => retain },
    presetsText: { get: () => presetsText },
    modelRulesText: { get: () => modelRulesText },
  }
  const state = { globalError: null, rules: [], updatedAt: null, warned: new Set(), disposed: false }
  return { ctx, config, state, writes, warnings }
}

test('projects percentages onto the selected preset only', async () => {
  const entries = [presetEntry('preset-standard'), presetEntry('preset-chat')]
  const { ctx, config, writes } = harness({ entries })
  await reconcile(ctx, config)
  assert.equal(writes.length, 1)
  assert.equal(writes[0].id, 'preset-standard')
  assert.deepEqual(writes[0].config, { thresholdRatio: 0.7, retainRatio: 0.16, retainTail: true })
})

test('DSH 0.3 gets the legacy config keys and keeps its compactionRetries', async () => {
  const entries = [presetEntry('preset-standard')]
  entries[0].options.config.plugins[1].config[0].config = {
    thresholdRatio: 0.8, compactionRetries: 3, retainTokens: 5000,
  }
  const { ctx, config, state, writes } = harness({ entries, runtimeVersion: '0.3.0-rc.5' })
  await reconcile(ctx, config, state)
  assert.equal(state.engineMode, 'legacy')
  assert.equal(writes.length, 1)
  assert.deepEqual(writes[0].config, {
    thresholdRatio: 0.7, retainRatio: 0.16, compactionRetries: 3,
  })
  assert.equal('retainTail' in writes[0].config, false)
  await reconcile(ctx, config, state)
  assert.equal(writes.length, 1, 'legacy config matches after the first rewrite')
})

test('a 0.4-written config is downgraded for DSH 0.3 so retainTail does not break its loader', async () => {
  const entries = [presetEntry('preset-standard')]
  entries[0].options.config.plugins[1].config[0].config = {
    thresholdRatio: 0.7, retainRatio: 0.16, retainTail: true,
  }
  const { ctx, config, writes } = harness({ entries, runtimeVersion: '0.3.0-rc.1' })
  await reconcile(ctx, config)
  assert.equal(writes.length, 1)
  assert.deepEqual(writes[0].config, { thresholdRatio: 0.7, retainRatio: 0.16 })
})

test('fixed-token rules on DSH 0.3 use the legacy output-reserved cap', async () => {
  const entries = [presetEntry('preset-standard')]
  const llm = {
    resolveModelInfo: async (provider, model) => ({
      provider, id: model, name: model, context: { contextWindow: 1048576 }, defaultMaxTokens: 256000,
    }),
  }
  const rules = JSON.stringify([{ provider: 'p', model: 'm', triggerTokens: 900000 }])
  const { ctx, config, state, writes } = harness({ entries, modelRulesText: rules, llm, runtimeVersion: '0.3.0-rc.5' })
  await reconcile(ctx, config, state)
  assert.equal(writes.length, 1)
  assert.equal(writes[0].config.retainTail, undefined)
  assert.equal(state.rules[0].status, 'clamped')
  // 1048576 - 256000 - 65536 = 727040
  assert.equal(state.rules[0].effectiveTriggerTokens, 727040)
  assert.equal(state.rules[0].capTokens, 727040)
})

test('an empty preset list manages every preset that mounts compaction', async () => {
  const entries = [presetEntry('preset-standard'), presetEntry('preset-chat')]
  const { ctx, config, writes } = harness({ entries, presetsText: '' })
  await reconcile(ctx, config)
  assert.deepEqual(writes.map(w => w.id).sort(), ['preset-chat', 'preset-standard'])
})

test('invalid percentages report a validation error and write nothing', async () => {
  const entries = [presetEntry('preset-standard')]
  const { ctx, config, state, writes, warnings } = harness({ entries, threshold: 20 })
  await reconcile(ctx, config, state)
  assert.equal(writes.length, 0)
  assert.match(state.globalError, /30–95%/)
  assert.ok(warnings.some(message => message.includes('全局百分比无效')))
})

test('apply arms the reconcile loop and projects on activation', async () => {
  const entries = [presetEntry('preset-standard')]
  const { ctx, config, writes } = harness({ entries })
  const mod = await import(`${INSTALLED}?apply=1`)
  const effects = []
  ctx.effect = fn => { const cleanup = fn(); effects.push(cleanup); return () => cleanup?.() }
  mod.apply(ctx, config)
  await new Promise(resolve => setTimeout(resolve, 700))
  assert.equal(writes.length, 1)
  assert.deepEqual(writes[0].config, { thresholdRatio: 0.7, retainRatio: 0.16, retainTail: true })
  for (const cleanup of effects) cleanup?.()
})

test('apply escapes the HMR transaction context so later config edits are not rejected as nested', async () => {
  const entries = [presetEntry('preset-standard')]
  const { ctx, config, writes, warnings } = harness({ entries })
  // DSH 0.4: plugin reloads run inside an HMR transaction (AsyncLocalStorage).
  // Timers created there inherit it; configEditor.edit() then rejects with
  // "HMR transactions cannot be nested" on every tick.
  const executing = new AsyncLocalStorage()
  const edit = ctx.get('configEditor').edit
  ctx.get('configEditor').edit = async (...args) => {
    if (executing.getStore()) throw new Error('HMR transactions cannot be nested')
    return edit(...args)
  }
  const baseGet = ctx.get
  ctx.get = name => (name === 'hmr' ? { executing } : baseGet(name))
  const effects = []
  ctx.effect = fn => { const cleanup = fn(); effects.push(cleanup); return () => cleanup?.() }
  const mod = await import(`${INSTALLED}?apply=hmr`)
  await executing.run(true, async () => {
    mod.apply(ctx, config)
  })
  await new Promise(resolve => setTimeout(resolve, 700))
  assert.equal(writes.length, 1)
  assert.equal(warnings.length, 0)
  assert.deepEqual(writes[0].config, { thresholdRatio: 0.7, retainRatio: 0.16, retainTail: true })
  for (const cleanup of effects) cleanup?.()
})

test('fixed-token rules become modelPolicies on each selected preset', async () => {
  const entries = [presetEntry('preset-standard'), presetEntry('preset-chat')]
  const llm = {
    resolveModelInfo: async (provider, model) => ({
      provider, id: model, name: model, context: { contextWindow: 1048576 }, defaultMaxTokens: 64000,
    }),
  }
  const rules = JSON.stringify([
    { provider: 'aila', model: 'glm-5.3', triggerTokens: 512000, retainPercent: null },
    { provider: 'aila', model: 'small', triggerTokens: 200000, retainPercent: 8 },
  ])
  const { ctx, config, writes } = harness({ entries, modelRulesText: rules, llm, presetsText: '' })
  await reconcile(ctx, config)
  assert.equal(writes.length, 2)
  for (const write of writes) {
    const config = write.config
    assert.equal(config.thresholdRatio, 0.7)
    assert.equal(config.retainRatio, 0.16)
    assert.equal(config.retainTail, true)
    assert.equal(config.modelPolicies.length, 2)
    assert.equal(Math.floor(1048576 * config.modelPolicies[0].thresholdRatio), 512000)
    assert.equal('retainRatio' in config.modelPolicies[0], false)
    assert.equal(config.modelPolicies[1].retainRatio, 0.08)
  }
})

test('a rule the backend would reject is skipped, the rest still applies', async () => {
  const entries = [presetEntry('preset-standard')]
  const llm = {
    resolveModelInfo: async (provider, model) => {
      if (model === 'missing') throw new Error('unknown model')
      return { provider, id: model, name: model, context: { contextWindow: 1048576 } }
    },
  }
  const rules = JSON.stringify([
    { provider: 'aila', model: 'missing', triggerTokens: 100000 },
    { provider: 'aila', model: 'glm-5.3', triggerTokens: 512000 },
  ])
  const { ctx, config, writes } = harness({ entries, modelRulesText: rules, llm })
  await reconcile(ctx, config)
  assert.equal(writes.length, 1)
  assert.deepEqual(writes[0].config.modelPolicies.map(p => p.model), ['glm-5.3'])
})

test('a temporary model lookup failure keeps the previously written fixed rule', async () => {
  const entries = [presetEntry('preset-standard')]
  let fail = false
  const llm = {
    resolveModelInfo: async (provider, model) => {
      if (fail) throw new Error('temporary failure')
      return { provider, id: model, name: model, context: { contextWindow: 1048576 }, defaultMaxTokens: 64000 }
    },
  }
  const rules = JSON.stringify([{ provider: 'p', model: 'm', triggerTokens: 512000 }])
  const { ctx, config, state, writes } = harness({ entries, modelRulesText: rules, llm })
  await reconcile(ctx, config, state)
  assert.equal(writes.length, 1)
  assert.deepEqual(writes[0].config.modelPolicies.map(p => p.model), ['m'])
  fail = true
  state.modelCache = null
  await reconcile(ctx, config, state)
  assert.equal(writes.length, 1, 'no rewrite while the lookup is failing')
  fail = false
  state.modelCache = null
  await reconcile(ctx, config, state)
  assert.equal(writes.length, 1, 'unchanged after recovery')
})

test('a clamped rule reports its effective trigger and the engine cap', async () => {
  const entries = [presetEntry('preset-standard')]
  const llm = {
    resolveModelInfo: async (provider, model) => ({
      provider, id: model, name: model, context: { contextWindow: 524288 }, defaultMaxTokens: 64000,
    }),
  }
  const rules = JSON.stringify([{ provider: 'p', model: 'm', triggerTokens: 512000 }])
  const { ctx, config, state, writes, warnings } = harness({ entries, modelRulesText: rules, llm })
  await reconcile(ctx, config, state)
  assert.equal(writes.length, 1)
  assert.equal(Math.floor(524288 * writes[0].config.modelPolicies[0].thresholdRatio), 512000)
  assert.equal(state.rules[0].status, 'clamped')
  // DSH 0.4.0-rc.1: cap = W - default headroom 32768 = 491520 (output reservation not deducted).
  assert.equal(state.rules[0].effectiveTriggerTokens, 491520)
  assert.equal(state.rules[0].capTokens, 491520)
  assert.ok(warnings.some(message => message.includes('491520')))
})

test('a model without a declared window is unresolved; other rules still apply', async () => {
  const entries = [presetEntry('preset-standard')]
  const llm = {
    resolveModelInfo: async (provider, model) => ({
      provider, id: model, name: model,
      context: model === 'no-window' ? undefined : { contextWindow: 1048576 },
      defaultMaxTokens: 64000,
    }),
  }
  const rules = JSON.stringify([
    { provider: 'p', model: 'no-window', triggerTokens: 100000 },
    { provider: 'p', model: 'ok', triggerTokens: 512000 },
  ])
  const { ctx, config, state, writes } = harness({ entries, modelRulesText: rules, llm })
  await reconcile(ctx, config, state)
  assert.equal(writes.length, 1)
  assert.deepEqual(writes[0].config.modelPolicies.map(p => p.model), ['ok'])
  assert.equal(state.rules.find(r => r.model === 'no-window').status, 'unresolved')
  assert.equal(state.rules.find(r => r.model === 'ok').status, 'ok')
})

test('global retain >= trigger is reported and leaves presets untouched', async () => {
  const entries = [presetEntry('preset-standard')]
  const { ctx, config, state, writes } = harness({ entries, threshold: 40, retain: 40 })
  await reconcile(ctx, config, state)
  assert.equal(writes.length, 0)
  assert.match(state.globalError, /保留比例必须小于触发阈值/)
})

test('an empty rule table removes modelPolicies and a retainTokens conflict is cleaned', async () => {
  const entries = [presetEntry('preset-standard')]
  const basic = entries[0].options.config.plugins[1].config[0]
  basic.config = {
    retainTokens: 50000,
    modelPolicies: [{ provider: 'old', model: 'x', thresholdRatio: 0.5 }],
  }
  const { ctx, config, writes, state } = harness({ entries, threshold: 72, retain: 15 })
  await reconcile(ctx, config, state)
  assert.equal(writes.length, 1)
  assert.equal(writes[0].config.thresholdRatio, 0.72)
  assert.equal(writes[0].config.retainRatio, 0.15)
  assert.equal(writes[0].config.retainTail, true)
  assert.equal('retainTokens' in writes[0].config, false)
  assert.equal('modelPolicies' in writes[0].config, false)
})

test('a global change while a lookup is failing keeps that rule policy', async () => {
  const entries = [presetEntry('preset-standard')]
  let fail = false
  const llm = {
    resolveModelInfo: async (provider, model) => {
      if (fail) throw new Error('temporary failure')
      return { provider, id: model, name: model, context: { contextWindow: 1048576 }, defaultMaxTokens: 64000 }
    },
  }
  const rules = JSON.stringify([{ provider: 'p', model: 'm', triggerTokens: 512000 }])
  const harnessed = harness({ entries, modelRulesText: rules, llm })
  await reconcile(harnessed.ctx, harnessed.config, harnessed.state)
  assert.equal(harnessed.writes.length, 1)
  fail = true
  harnessed.state.modelCache = null
  harnessed.config.thresholdPercent = { get: () => 80 }
  await reconcile(harnessed.ctx, harnessed.config, harnessed.state)
  assert.equal(harnessed.writes.length, 2)
  const latest = harnessed.writes[1].config
  assert.equal(latest.thresholdRatio, 0.8)
  assert.deepEqual(latest.modelPolicies.map(p => p.model), ['m'])
  assert.equal(Math.floor(1048576 * latest.modelPolicies[0].thresholdRatio), 512000)
})

test('apply registers a read-only status route carrying the global error', async () => {
  const entries = [presetEntry('preset-standard')]
  const { ctx, config, writes } = harness({ entries, threshold: 20 })
  const routes = []
  const effects = []
  ctx.inject = (deps, callback) => {
    if (deps.includes('webServer')) {
      callback({
        effect: fn => fn(),
        webServer: {
          register: (route) => {
            routes.push(route)
            return () => {}
          },
        },
      })
    }
  }
  ctx.effect = (fn) => { const cleanup = fn(); effects.push(cleanup); return () => cleanup?.() }
  const mod = await import(`${INSTALLED}?apply=status`)
  mod.apply(ctx, config)
  await new Promise(resolve => setTimeout(resolve, 700))
  assert.equal(routes.length, 1)
  assert.equal(routes[0].kind, 'exact')
  assert.equal(routes[0].path, '/plugins/dsh-compaction-tuner/status')
  const res = {
    status: 0,
    writeHead(status) { this.status = status },
    end(body) { this.body = body },
  }
  routes[0].handler({ method: 'GET' }, res)
  assert.equal(res.status, 200)
  const payload = JSON.parse(res.body)
  assert.match(payload.globalError, /30–95%/)
  assert.equal(writes.length, 0)
  const post = { writeHead(status) { this.status = status }, end() {} }
  routes[0].handler({ method: 'POST' }, post)
  assert.equal(post.status, 405)
  for (const cleanup of effects) cleanup?.()
})

test('extra keys on a matching model policy survive while trigger/retention are rebuilt', async () => {
  const entries = [presetEntry('preset-standard')]
  const basic = entries[0].options.config.plugins[1].config[0]
  basic.config = {
    thresholdRatio: 0.8,
    retainRatio: 0.16,
    modelPolicies: [{
      provider: 'p', model: 'm', thresholdRatio: 0.4, retainTokens: 1234,
      headroomTokens: 7777, summarizationModel: 'cheap',
    }],
  }
  const llm = {
    resolveModelInfo: async (provider, model) => ({
      provider, id: model, name: model, context: { contextWindow: 1048576 }, defaultMaxTokens: 64000,
    }),
  }
  const rules = JSON.stringify([{ provider: 'p', model: 'm', triggerTokens: 512000 }])
  const { ctx, config, state, writes } = harness({ entries, modelRulesText: rules, llm })
  await reconcile(ctx, config, state)
  assert.equal(writes.length, 1)
  const policy = writes[0].config.modelPolicies[0]
  assert.equal(policy.headroomTokens, 7777)
  assert.equal(policy.summarizationModel, 'cheap')
  assert.equal('retainTokens' in policy, false)
  assert.equal('retainRatio' in policy, false)
  assert.equal('retainTail' in policy, false, 'inherits the global retainTail: true')
  assert.equal(writes[0].config.retainTail, true)
  assert.equal(Math.floor(1048576 * policy.thresholdRatio), 512000)
})

test('a 0.4.1-written config is rewritten for DSH 0.4: retainTail on, compactionRetries removed', async () => {
  const entries = [presetEntry('preset-standard')]
  const basic = entries[0].options.config.plugins[1].config[0]
  // Snapshot from the 0.4.1 era (DSH 0.3): no retainTail, old retry key still present.
  basic.config = {
    thresholdRatio: 0.7,
    retainRatio: 0.15,
    compactionRetries: 2,
    modelPolicies: [{ provider: 'p', model: 'm', thresholdRatio: 0.5, compactionRetries: 2, retainTail: false }],
  }
  const llm = {
    resolveModelInfo: async (provider, model) => ({
      provider, id: model, name: model, context: { contextWindow: 1048576 }, defaultMaxTokens: 64000,
    }),
  }
  const rules = JSON.stringify([{ provider: 'p', model: 'm', triggerTokens: 512000, retainPercent: 10 }])
  const { ctx, config, state, writes } = harness({ entries, threshold: 70, retain: 15, modelRulesText: rules, llm })
  await reconcile(ctx, config, state)
  assert.equal(writes.length, 1)
  assert.equal(writes[0].config.retainTail, true)
  assert.equal('compactionRetries' in writes[0].config, false)
  const policy = writes[0].config.modelPolicies[0]
  assert.equal('compactionRetries' in policy, false)
  assert.equal('retainTail' in policy, false, 'normalized to inherit the global retainTail')
  assert.equal(policy.retainRatio, 0.1)
})

test('inactive or disabled preset rows are skipped and excluded from editablePresets', async () => {
  const active = presetEntry('preset-standard')
  const inactive = presetEntry('preset-chat')
  inactive.fiber = { state: 3 }
  const disabled = presetEntry('preset-ptc')
  disabled.disabled = true
  const { ctx, config, state, writes } = harness({ entries: [active, inactive, disabled], presetsText: '' })
  await reconcile(ctx, config, state)
  assert.deepEqual(writes.map(write => write.id), ['preset-standard'])
  assert.deepEqual(state.editablePresets, ['standard'])
})

test('model resolution is cached across ticks and invalidated by cache expiry', async () => {
  const entries = [presetEntry('preset-standard')]
  let calls = 0
  const llm = {
    resolveModelInfo: async (provider, model) => {
      calls += 1
      return { provider, id: model, name: model, context: { contextWindow: 1048576 }, defaultMaxTokens: 64000 }
    },
  }
  const rules = JSON.stringify([{ provider: 'p', model: 'm', triggerTokens: 512000 }])
  const { ctx, config, state, writes } = harness({ entries, modelRulesText: rules, llm })
  await reconcile(ctx, config, state)
  assert.equal(calls, 1)
  assert.equal(writes.length, 1)
  await reconcile(ctx, config, state)
  assert.equal(calls, 1, 'second tick reuses the cached resolution')
  assert.equal(writes.length, 1)
  state.modelCache.expiresAt = Date.now() - 1
  await reconcile(ctx, config, state)
  assert.equal(calls, 2, 'expired cache triggers a fresh resolution')
  assert.equal(writes.length, 1, 'same values, no extra write')
})

test('changing a rule or the global retain percentage re-resolves models', async () => {
  const entries = [presetEntry('preset-standard')]
  let calls = 0
  const llm = {
    resolveModelInfo: async (provider, model) => {
      calls += 1
      return { provider, id: model, name: model, context: { contextWindow: 1048576 }, defaultMaxTokens: 64000 }
    },
  }
  const initial = JSON.stringify([{ provider: 'p', model: 'm', triggerTokens: 512000 }])
  const h = harness({ entries, modelRulesText: initial, llm })
  await reconcile(h.ctx, h.config, h.state)
  assert.equal(calls, 1)
  h.config.modelRulesText = { get: () => JSON.stringify([{ provider: 'p', model: 'm', triggerTokens: 400000 }]) }
  await reconcile(h.ctx, h.config, h.state)
  assert.equal(calls, 2, 'rule change re-resolves')
  h.config.retainPercent = { get: () => 10 }
  await reconcile(h.ctx, h.config, h.state)
  assert.equal(calls, 3, 'global retain change re-resolves for inheritance')
})

test('unresolved rules use the shorter retry window', async () => {
  const entries = [presetEntry('preset-standard')]
  const llm = {
    resolveModelInfo: async (provider, model) => ({ provider, id: model, name: model, context: undefined }),
  }
  const rules = JSON.stringify([{ provider: 'p', model: 'm', triggerTokens: 512000 }])
  const { ctx, config, state } = harness({ entries, modelRulesText: rules, llm })
  const before = Date.now()
  await reconcile(ctx, config, state)
  const ttl = state.modelCache.expiresAt - before
  assert.ok(ttl <= 10_500, `expected the short retry window, got ${ttl}`)
})

test('a warning can reappear after the configuration changes', async () => {
  const entries = [presetEntry('preset-standard')]
  const h = harness({ entries, threshold: 20 })
  await reconcile(h.ctx, h.config, h.state)
  assert.equal(h.warnings.length, 1)
  h.config.thresholdPercent = { get: () => 80 }
  await reconcile(h.ctx, h.config, h.state)
  assert.equal(h.warnings.length, 1, 'a valid configuration emits no warning')
  h.config.thresholdPercent = { get: () => 20 }
  await reconcile(h.ctx, h.config, h.state)
  assert.equal(h.warnings.length, 2, 'the same warning is emitted again for the new configuration')
})
