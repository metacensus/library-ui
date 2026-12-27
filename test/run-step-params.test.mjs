// Which params of an analysis step a change set.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stepParamsChanged } from '@metacensus/library-ui'

const step = (...params) => ({
  params: params.map(([name, value]) => ({ name, value })),
})
const num = (n) => ({ kind: 'Number', number: n })

test('a param whose value differs is returned', () => {
  const before = step(['alpha', num('1')], ['beta', num('2')])
  const after = step(['alpha', num('1')], ['beta', num('3')])
  assert.deepEqual(stepParamsChanged(before, after), ['beta'])
})

test('an added param is returned in the later step order', () => {
  const before = step(['b', num('2')])
  const after = step(['a', num('1')], ['b', num('2')])
  assert.deepEqual(stepParamsChanged(before, after), ['a'])
})

test('a removed param is returned', () => {
  const before = step(['a', num('1')], ['b', num('2')])
  const after = step(['b', num('2')])
  assert.deepEqual(stepParamsChanged(before, after), ['a'])
})

test('a step added returns every param', () => {
  assert.deepEqual(
    stepParamsChanged(undefined, step(['a', num('1')], ['b', num('2')])),
    ['a', 'b'],
  )
})

test('a step removed returns every param', () => {
  assert.deepEqual(
    stepParamsChanged(step(['a', num('1')], ['b', num('2')]), undefined),
    ['a', 'b'],
  )
})

test('identical steps return none', () => {
  const s = () => step(['a', num('1')], ['b', { kind: 'List', items: [1, 2] }])
  assert.deepEqual(stepParamsChanged(s(), s()), [])
  assert.deepEqual(stepParamsChanged(undefined, undefined), [])
})
