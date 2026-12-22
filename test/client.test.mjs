import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

const src = fs.readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
let captured
const fakeWindow = { __ModuleLoader__: { load: (m) => { captured = m } } }
new Function('window', src)(fakeWindow)

const requireStub = (id) => {
  if (id === 'react/jsx-runtime') return { jsx: () => null, jsxs: () => null }
  if (id === 'react') return { useState: v => [v, () => {}], useEffect: () => {} }
  if (id === '@deepseek-ai/dsh-client-ui-primitives/client') return {}
  throw new Error(`unexpected require ${id}`)
}
const mod = captured.factory(requireStub)
const { parseRuleRows, readRuleRows, settingsModelRulesField, settingsNumberRangeField } = mod._test

test('pending rule rows survive a reload and stay editable', () => {
  const text = JSON.stringify([
    { provider: 'aila', model: 'glm-5.3', triggerTokens: null, retainPercent: null },
    { provider: 'workbuddy', model: 'deepseek-v4.1-flash', triggerTokens: 512000, retainPercent: 10 },
  ])
  assert.deepEqual(readRuleRows(text), [
    { provider: 'aila', model: 'glm-5.3', triggerTokens: null, retainPercent: null },
    { provider: 'workbuddy', model: 'deepseek-v4.1-flash', triggerTokens: 512000, retainPercent: 10 },
  ])
})

test('the rule field accepts pending rows but rejects malformed ones', () => {
  const spec = settingsModelRulesField('modelRulesText')
  const parsed = (text) => spec.parse(text)
  assert.deepEqual(parsed('[{"provider":"a","model":"m","triggerTokens":null}]'), {
    kind: 'set', value: '[{"provider":"a","model":"m","triggerTokens":null}]',
  })
  assert.equal(parsed('[{"provider":"a","model":"m","triggerTokens":"x"}]'), undefined)
  assert.equal(parsed('[{"provider":"a","model":"m","triggerTokens":512000,"retainPercent":99}]'), undefined)
  assert.equal(parsed('[{"provider":"","model":"m","triggerTokens":512000}]'), undefined)
})

test('client injects the model catalog remote', () => {
  assert.ok(mod.inject.includes('remote.models'))
  assert.ok(mod.inject.includes('remote.agentPresets'))
})

test('duplicate saved rows are collapsed and malformed JSON reports an error', () => {
  const text = JSON.stringify([
    { provider: 'p', model: 'm', triggerTokens: 512000, retainPercent: null },
    { provider: 'p', model: 'm', triggerTokens: 600000, retainPercent: null },
  ])
  assert.deepEqual(readRuleRows(text), [
    { provider: 'p', model: 'm', triggerTokens: 512000, retainPercent: null },
  ])
  assert.deepEqual(parseRuleRows('not json'), { rules: [], error: 'invalid-json' })
  assert.deepEqual(parseRuleRows('{}'), { rules: [], error: 'not-array' })
})

test('the rule field rejects duplicate rows; number fields enforce their range', () => {
  const spec = settingsModelRulesField('modelRulesText')
  assert.equal(spec.parse('[{"provider":"a","model":"m","triggerTokens":1},{"provider":"a","model":"m","triggerTokens":2}]'), undefined)
  const threshold = settingsNumberRangeField('thresholdPercent', 30, 95)
  const retain = settingsNumberRangeField('retainPercent', 4, 40)
  assert.deepEqual(threshold.parse('70'), { kind: 'set', value: 70 })
  assert.equal(threshold.parse('20'), undefined)
  assert.deepEqual(retain.parse('16'), { kind: 'set', value: 16 })
  assert.equal(retain.parse('40.5'), undefined)
  assert.deepEqual(retain.parse(''), { kind: 'clear' })
})
