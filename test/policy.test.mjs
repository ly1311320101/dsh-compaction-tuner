import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ENGINE_LEGACY, ENGINE_MODERN, buildModelPolicy, effectiveTriggerTokens, engineModeOf, hasCompaction,
  matchesRatios, parseModelRules, parseModelRulesStrict, parsePresetIds, validateRatios, withRatios,
} from '../lib/policy.js'

/** A miniature preset definition shaped like the shipped standard preset. */
function definition() {
  return {
    id: 'standard',
    order: 1,
    plugins: [
      { id: 'persona', name: '@deepseek-ai/dsh-persona', config: { prefix: 'hi {{model}}' } },
      {
        id: 'compaction',
        name: 'cordis:group',
        group: true,
        isolate: { compaction: true, toolResultPruner: true },
        config: [
          { id: 'compaction-basic', name: '@deepseek-ai/dsh-compaction-basic' },
          { id: 'command-compact', name: '@deepseek-ai/dsh-command-compact' },
          {
            id: 'tool-result-pruner',
            name: '@deepseek-ai/dsh-compaction-tool-result-pruner',
            config: { thresholdChars: 8192 },
          },
        ],
      },
      { id: 'tool-bash', name: '@deepseek-ai/dsh-tool-bash', disabled: { __jsExpr: "process.platform === 'win32'" } },
    ],
  }
}

test('validateRatios rejects out-of-range and inverted pairs', () => {
  assert.equal(validateRatios(70, 16), undefined)
  assert.match(validateRatios(20, 16), /30–95/)
  assert.match(validateRatios(30, 30), /小于/)
  assert.match(validateRatios(Number.NaN, 16), /数字/)
})

test('engineModeOf maps DSH 0.3 to legacy and DSH 0.4+ to modern', () => {
  assert.equal(engineModeOf('0.3.0-rc.1'), ENGINE_LEGACY)
  assert.equal(engineModeOf('0.3.0-rc.5'), ENGINE_LEGACY)
  assert.equal(engineModeOf('0.4.0-alpha.1'), ENGINE_MODERN)
  assert.equal(engineModeOf('0.4.0-rc.1'), ENGINE_MODERN)
  assert.equal(engineModeOf('1.0.0-rc.1'), ENGINE_MODERN)
  assert.equal(engineModeOf('unknown'), undefined)
  assert.equal(engineModeOf(undefined), undefined)
})

test('withRatios only touches the compaction-basic leaf', () => {
  const before = definition()
  const after = withRatios(before, 70, 16)
  assert.deepEqual(after.plugins[1].config[0].config, {
    thresholdRatio: 0.7, retainRatio: 0.16, retainTail: true,
  })
  assert.deepEqual(after.plugins[0], before.plugins[0])
  assert.deepEqual(after.plugins[1].config[1], before.plugins[1].config[1])
  assert.deepEqual(after.plugins[1].config[2], before.plugins[1].config[2])
  assert.deepEqual(after.plugins[2], before.plugins[2], 'loader expression survives')
  assert.deepEqual(before, definition(), 'input is not mutated')
})

test('legacy DSH 0.3 mode keeps compactionRetries and never writes retainTail', () => {
  const before = definition()
  before.plugins[1].config[0].config = { thresholdRatio: 0.8, compactionRetries: 3, retainTokens: 123 }
  const after = withRatios(before, 70, 15, [], ENGINE_LEGACY)
  assert.deepEqual(after.plugins[1].config[0].config, {
    thresholdRatio: 0.7, retainRatio: 0.15, compactionRetries: 3,
  })
  assert.equal(matchesRatios(after, 70, 15, [], ENGINE_LEGACY), true)
  assert.equal(matchesRatios(after, 70, 15, [], ENGINE_MODERN), false, 'modern 0.4 needs retainTail')

  // A config written by 0.5.0 on DSH 0.4 must be downgraded before running on 0.3.
  const modern = definition()
  modern.plugins[1].config[0].config = { thresholdRatio: 0.7, retainRatio: 0.15, retainTail: true }
  assert.equal(matchesRatios(modern, 70, 15, [], ENGINE_LEGACY), false)
  assert.deepEqual(withRatios(modern, 70, 15, [], ENGINE_LEGACY).plugins[1].config[0].config, {
    thresholdRatio: 0.7, retainRatio: 0.15,
  })
})
test('withRatios preserves sibling keys already on compaction-basic', () => {
  const before = definition()
  before.plugins[1].config[0].config = { headroomTokens: 16384, thresholdRatio: 0.8 }
  const after = withRatios(before, 70, 16)
  assert.deepEqual(after.plugins[1].config[0].config, {
    headroomTokens: 16384, thresholdRatio: 0.7, retainRatio: 0.16, retainTail: true,
  })
})

test('matchesRatios ignores non-compaction presets', () => {
  assert.equal(hasCompaction(definition()), true)
  assert.equal(matchesRatios(definition(), 70, 16), false)
  assert.equal(matchesRatios(withRatios(definition(), 70, 16), 70, 16), true)
  assert.equal(matchesRatios({ id: 'chat', plugins: [{ id: 'persona' }] }, 70, 16), true)
})

test('a config without retainTail is stale and gets rewritten (DSH 0.4 retention form)', () => {
  const legacy = definition()
  // Exactly what 0.4.1 wrote under DSH 0.3: no retainTail, so retainRatio is inert in 0.4.
  legacy.plugins[1].config[0].config = { thresholdRatio: 0.7, retainRatio: 0.16 }
  assert.equal(matchesRatios(legacy, 70, 16), false)
  const upgraded = withRatios(legacy, 70, 16)
  assert.deepEqual(upgraded.plugins[1].config[0].config, {
    thresholdRatio: 0.7, retainRatio: 0.16, retainTail: true,
  })
  assert.equal(matchesRatios(upgraded, 70, 16), true)
})

test('withRatios removes compactionRetries (removed from compaction-basic in DSH 0.4)', () => {
  const before = definition()
  before.plugins[1].config[0].config = { thresholdRatio: 0.8, compactionRetries: 3 }
  assert.equal(matchesRatios(before, 70, 16), false)
  const after = withRatios(before, 70, 16)
  assert.equal('compactionRetries' in after.plugins[1].config[0].config, false)
  assert.equal(after.plugins[1].config[0].config.retainTail, true)
})

test('effectiveTriggerTokens mirrors the engine cap', () => {
  // DSH 0.4.0-rc.1: floor(min(W * ratio, W - 32768)), the output reservation is not deducted.
  assert.equal(effectiveTriggerTokens(1048576, 70), 734003)
  assert.equal(effectiveTriggerTokens(262144, 80), 209715)
  assert.equal(effectiveTriggerTokens(262144, 95), 229376, 'capped by W - headroomTokens')
  assert.equal(effectiveTriggerTokens(524288, 70, 65536), 367001)
  // DSH 0.3: floor(min(W * ratio, W - reserved - 65536)).
  assert.equal(effectiveTriggerTokens(1048576, 70, undefined, ENGINE_LEGACY, 256000), 727040)
  assert.equal(effectiveTriggerTokens(1048576, 70, undefined, ENGINE_MODERN, 256000), 734003)
})

test('parsePresetIds splits commas and whitespace', () => {
  assert.deepEqual(parsePresetIds('standard'), ['standard'])
  assert.deepEqual(parsePresetIds(' standard, chat  ptc '), ['standard', 'chat', 'ptc'])
  assert.deepEqual(parsePresetIds(''), [])
})

test('parseModelRules keeps well-formed rows and drops malformed ones', () => {
  const rules = parseModelRules(JSON.stringify([
    { provider: 'aila', model: 'glm-5.3', triggerTokens: 512000, retainPercent: 16 },
    { provider: 'aila', model: 'glm-5.3', triggerTokens: 100 },            // duplicate
    { provider: 'workbuddy', model: 'deepseek-v4.1-flash', triggerTokens: 500000, retainPercent: null },
    { provider: 'x', model: 'y', triggerTokens: 0 },
    { provider: '', model: 'y', triggerTokens: 10 },
    null,
  ]))
  assert.deepEqual(rules, [
    { provider: 'aila', model: 'glm-5.3', triggerTokens: 512000, retainPercent: 16 },
    { provider: 'workbuddy', model: 'deepseek-v4.1-flash', triggerTokens: 500000 },
  ])
  assert.deepEqual(parseModelRules('not json'), [])
  assert.deepEqual(parseModelRules(''), [])
})

test('buildModelPolicy reproduces the typed token count exactly', () => {
  const rule = { provider: 'p', model: 'm', triggerTokens: 512000 }
  const built = buildModelPolicy(rule, 1048576, 0.16)
  assert.equal(built.error, undefined)
  assert.equal(built.policy.retainRatio, undefined, 'retention inherited from the global ratio')
  assert.equal(Math.floor(1048576 * built.policy.thresholdRatio), 512000)
  assert.equal(built.effectiveTriggerTokens, 512000)
  assert.equal(built.retainTokens, Math.floor((1048576 - 0) * 0.16))

  const withOwnRetain = buildModelPolicy({ ...rule, retainPercent: 10 }, 1048576, 0.16)
  assert.deepEqual(withOwnRetain.policy, {
    provider: 'p', model: 'm', thresholdRatio: (512000.5) / 1048576, retainRatio: 0.1,
  })
})

test('buildModelPolicy reports the engine cap and clamps without changing exactness', () => {
  const rule = { provider: 'p', model: 'm', triggerTokens: 512000 }
  // DSH 0.4.0-rc.1: a 512K window with the default 32768 headroom. The 64000-token
  // output reservation no longer lowers the trigger: cap = 524288 - 32768 = 491520.
  const built = buildModelPolicy(rule, 524288, 0.15, 64000)
  assert.equal(built.error, undefined)
  assert.equal(built.clamped, true)
  assert.equal(built.capTokens, 491520)
  assert.equal(built.effectiveTriggerTokens, 491520)
  assert.equal(Math.floor(524288 * built.policy.thresholdRatio), 512000)
  // The tail is still sized from the message budget W - output reservation.
  assert.equal(built.retainTokens, Math.floor((524288 - 64000) * 0.15))

  const fits = buildModelPolicy({ ...rule, triggerTokens: 300000 }, 524288, 0.15, 64000)
  assert.equal(fits.clamped, false)
  assert.equal(fits.effectiveTriggerTokens, 300000)

  // A retention larger than the (headroom-capped) trigger: with a 50000-token window
  // and the default 32768 headroom, cap = 17232 while 40% of the window is 20000.
  const tooMuchRetain = buildModelPolicy(
    { ...rule, triggerTokens: 25000, retainPercent: 40 }, 50000, 0.15,
  )
  assert.match(tooMuchRetain.error, /保留比例过大/)
})

test('buildModelPolicy mirrors the legacy DSH 0.3 cap and headroom', () => {
  const rule = { provider: 'p', model: 'm', triggerTokens: 512000 }
  const legacy = buildModelPolicy(rule, 524288, 0.15, 64000, undefined, ENGINE_LEGACY)
  assert.equal(legacy.error, undefined)
  // DSH 0.3: cap = W - reserved - 65536 = 394752.
  assert.equal(legacy.capTokens, 394752)
  assert.equal(legacy.effectiveTriggerTokens, 394752)
  assert.equal(legacy.clamped, true)
  assert.equal(legacy.retainTokens, Math.floor((524288 - 64000) * 0.15))
  const modern = buildModelPolicy(rule, 524288, 0.15, 64000)
  assert.equal(modern.capTokens, 491520, '0.4 does not deduct the output reservation')
  // Legacy mode uses its own error text when headroom exhausts the window.
  assert.match(buildModelPolicy({ provider: 'p', model: 'm', triggerTokens: 100 }, 65536, 0.15, 0, undefined, ENGINE_LEGACY).error, /扣除输出预留与压缩余量/)
})

test('buildModelPolicy handles edge windows and tokens', () => {
  const rule = { provider: 'p', model: 'm', triggerTokens: 524287 }
  assert.equal(buildModelPolicy(rule, 524288, 0.15).error, undefined)
  assert.match(buildModelPolicy({ ...rule, triggerTokens: 524288 }, 524288, 0.15).error, /小于模型窗口/)
  assert.match(buildModelPolicy({ ...rule, triggerTokens: 100 }, 1, 0.15).error, /小于模型窗口|没有可用空间/)
  // The output reservation no longer limits the trigger, but it still reduces the tail budget.
  assert.match(buildModelPolicy(rule, 524288, 0.15, 600000).error, /扣除输出预留后没有可用空间/)
  // A window not larger than the default headroom leaves no pressure budget.
  assert.match(buildModelPolicy({ provider: 'p', model: 'm', triggerTokens: 100 }, 32768, 0.15).error, /扣除压缩余量后没有可用空间/)
})

test('buildModelPolicy rejects unusable rules', () => {
  assert.match(buildModelPolicy({ provider: 'p', model: 'm', triggerTokens: 10 }, 1048576, 0.16).error, /全局保留比例/)
  assert.match(buildModelPolicy({ provider: 'p', model: 'm', triggerTokens: 1048576 }, 1048576, 0.16).error, /小于模型窗口/)
  assert.match(buildModelPolicy({ provider: 'p', model: 'm', triggerTokens: 1000 }, undefined, 0.16).error, /窗口/)
  assert.equal(buildModelPolicy({ provider: 'p', model: 'm', triggerTokens: 100000, retainPercent: 5 }, 1048576, 0.16).error, undefined)
})

test('parseModelRulesStrict rejects malformed tables instead of treating them as empty', () => {
  assert.equal(parseModelRulesStrict('not json').error, '固定规则不是有效的 JSON')
  assert.equal(parseModelRulesStrict('{}').error, '固定规则必须是数组')
  assert.match(parseModelRulesStrict('[{"provider":"p","model":"m","triggerTokens":"x"}]').error, /触发 token/)
  assert.match(parseModelRulesStrict('[{"provider":"","model":"m","triggerTokens":1}]').error, /缺少/)
  assert.match(parseModelRulesStrict('[{"provider":"p","model":"m","triggerTokens":1},{"provider":"p","model":"m","triggerTokens":2}]').error, /重复/)
  const pending = parseModelRulesStrict('[{"provider":"p","model":"m","triggerTokens":null,"retainPercent":10}]')
  assert.equal(pending.error, undefined)
  assert.deepEqual(pending.rules, [])
  const ok = parseModelRulesStrict('[{"provider":"p","model":"m","triggerTokens":10,"retainPercent":10}]')
  assert.equal(ok.error, undefined)
  assert.deepEqual(ok.rules, [{ provider: 'p', model: 'm', triggerTokens: 10, retainPercent: 10 }])
})

test('withRatios writes and removes plugin-managed modelPolicies', () => {
  const policies = [
    { provider: 'aila', model: 'glm-5.3', thresholdRatio: 0.5 },
  ]
  const withPolicies = withRatios(definition(), 70, 16, policies)
  assert.deepEqual(withPolicies.plugins[1].config[0].config.modelPolicies, policies)
  assert.equal(matchesRatios(withPolicies, 70, 16, policies), true)
  assert.equal(matchesRatios(withPolicies, 70, 16, []), false)

  const cleared = withRatios(withPolicies, 70, 16, [])
  assert.equal('modelPolicies' in cleared.plugins[1].config[0].config, false)
  assert.equal(matchesRatios(withPolicies, 70, 16, []), false)
})

test('withRatios removes a conflicting retainTokens and matches sees it', () => {
  const before = definition()
  before.plugins[1].config[0].config = { retainTokens: 50000, thresholdRatio: 0.8 }
  assert.equal(matchesRatios(before, 70, 16), false)
  const after = withRatios(before, 70, 16)
  assert.equal('retainTokens' in after.plugins[1].config[0].config, false)
  assert.equal(after.plugins[1].config[0].config.retainRatio, 0.16)
  assert.equal(matchesRatios(after, 70, 16), true)
})
