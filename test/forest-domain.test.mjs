// forestDomain, run against the built package.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FAMILY_OF } from '@metacensus/library-ui/families'
import { forestDomain } from '@metacensus/library-ui'

test('ForestPlot and forestDomain are keyed in Charts', () => {
  assert.equal(FAMILY_OF.ForestPlot, 'charts')
  assert.equal(FAMILY_OF.forestDomain, 'charts')
})

const rows = (...pairs) => pairs.map(([low, high]) => ({ low, high }))
const linear = { scale: 'linear' }

test('a log domain is widened to 1, 2 and 5 per decade', () => {
  assert.deepEqual(forestDomain({}, rows([0.41, 0.94], [0.72, 1.68])), [0.2, 2])
  assert.deepEqual(forestDomain({}, rows([0.5, 2])), [0.5, 2])
  assert.deepEqual(forestDomain({}, rows([1.4, 27])), [1, 50])
})

test('a domain past three decades widens to powers of ten', () => {
  assert.deepEqual(forestDomain({}, rows([0.03, 40])), [0.01, 100])
})

test('one domain covers every set given', () => {
  assert.deepEqual(
    forestDomain({}, rows([0.41, 0.94]), rows([1.4, 27]), [
      { low: 0.58, high: 0.99 },
    ]),
    [0.2, 50],
  )
})

test('a log domain holds the null value, though every interval is above it', () => {
  const [lo, hi] = forestDomain({}, rows([2.5, 9]))
  assert.ok(lo <= 1 && hi >= 9)
  assert.deepEqual([lo, hi], [1, 10])
  assert.deepEqual(forestDomain({ nullValue: 0.5 }, rows([2.5, 9])), [0.5, 10])
})

test('a zero-width log domain takes the tick either side', () => {
  assert.deepEqual(forestDomain({}, rows([1, 1])), [0.5, 2])
})

test('a log domain leaves out a bound at or below 0 and does not throw', () => {
  assert.deepEqual(forestDomain({}, rows([0, 3], [-2, 0.4])), [0.2, 5])
})

test('a linear domain holds the null value and is widened to its ticks', () => {
  assert.deepEqual(forestDomain(linear, rows([-2.4, 0], [-0.9, 1.5])), [-3, 2])
  assert.deepEqual(forestDomain(linear, rows([0, 0])), [-1, 1])
  assert.deepEqual(forestDomain(linear, rows([1.2, 4.8])), [0, 5])
  assert.deepEqual(
    forestDomain({ scale: 'linear', nullValue: 1 }, rows([2, 4.8])),
    [1, 5],
  )
})

test('with no usable bound the log domain is 0.1 to 10, and a non-finite bound is left out', () => {
  assert.deepEqual(forestDomain({ nullValue: 0 }), [0.1, 10])
  assert.deepEqual(forestDomain({}, rows([NaN, Infinity])), [0.5, 2])
  assert.deepEqual(forestDomain({}, rows([NaN, 3], [1, 2])), [1, 5])
})
