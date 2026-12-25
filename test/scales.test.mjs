// The scales, run against the built package. `node --test --test-update-snapshots`
// rewrites test/expected/scales.json; read its diff before committing it.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import { FAMILY_OF } from '@metacensus/library-ui/families'
import {
  scaleBand,
  scaleLinear,
  scaleLog,
  scaleTime,
} from '@metacensus/library-ui'

const day = (iso) => new Date(`${iso}T00:00:00Z`)
const near = (actual, expected, message) =>
  assert.ok(
    Math.abs(actual - expected) <= 1e-9 * Math.max(1, Math.abs(expected)),
    `${message}: ${actual} is not ${expected}`,
  )

test('each scale is keyed in Charts', () => {
  for (const name of ['scaleLinear', 'scaleLog', 'scaleTime', 'scaleBand']) {
    assert.equal(FAMILY_OF[name], 'charts', name)
  }
})

// Each case: a scale, then values inside and at the ends of its domain.
const continuous = [
  ['linear', scaleLinear([0, 100], [0, 400]), [0, 25, 100]],
  ['linear, negative', scaleLinear([-5, 5], [10, 90]), [-5, 0, 3.5, 5]],
  ['linear, domain backwards', scaleLinear([10, 0], [0, 100]), [10, 4, 0]],
  ['linear, range backwards', scaleLinear([0, 1], [300, 0]), [0, 0.3, 1]],
  [
    'linear, nice',
    scaleLinear([0.13, 9.4], [0, 100], { nice: true }),
    [0, 5, 10],
  ],
  ['log', scaleLog([0.5, 8], [0, 300]), [0.5, 1, 4, 8]],
  ['log, decades', scaleLog([1, 100000], [40, 440]), [1, 10, 1000, 100000]],
  ['log, backwards', scaleLog([100, 1], [0, 200]), [100, 10, 1]],
  [
    'time',
    scaleTime([day('2026-01-01'), day('2026-12-31')], [0, 600]),
    [day('2026-01-01'), day('2026-07-01'), day('2026-12-31')],
  ],
].map(([name, scale, values]) => ({ name, scale, values }))

for (const { name, scale, values } of continuous) {
  test(`${name}: the domain's ends land on the range's ends and invert round-trips`, () => {
    const [d0, d1] = scale.domain
    const [r0, r1] = scale.range
    assert.equal(scale(d0), r0)
    assert.equal(scale(d1), r1)
    for (const value of values) {
      near(+scale.invert(scale(value)), +value, `${name} ${value}`)
    }
    near(+scale.invert(r0), +d0, 'invert of the range start')
    near(+scale.invert(r1), +d1, 'invert of the range end')
  })
}

test('nice widens the domain to ticks, keeping its direction', () => {
  const nice = { nice: true }
  assert.deepEqual(scaleLinear([0.13, 9.4], [0, 1], nice).domain, [0, 10])
  assert.deepEqual(scaleLinear([9.4, 0.13], [0, 1], nice).domain, [10, 0])
  assert.deepEqual(scaleLinear([0.13, 9.4], [0, 1]).domain, [0.13, 9.4])
  // Already on their ticks: float division must not widen them.
  assert.deepEqual(scaleLinear([0.3, 0.8], [0, 1], nice).domain, [0.3, 0.8])
  assert.deepEqual(scaleLinear([0.7, 1.4], [0, 1], nice).domain, [0.7, 1.4])
})

test('scaleLog nice widens the domain to ticks, keeping its direction', () => {
  const nice = { nice: true }
  assert.deepEqual(scaleLog([0.41, 1.68], [0, 1], nice).domain, [0.2, 2])
  assert.deepEqual(scaleLog([1.68, 0.41], [0, 1], nice).domain, [2, 0.2])
  assert.deepEqual(scaleLog([0.41, 1.68], [0, 1]).domain, [0.41, 1.68])
  // Past three decades the ticks are powers of ten, and so is the domain.
  assert.deepEqual(scaleLog([0.03, 40], [0, 1], nice).domain, [0.01, 100])
  // On their ticks already, or zero-width: the tick either side.
  assert.deepEqual(scaleLog([0.5, 2], [0, 1], nice).domain, [0.5, 2])
  assert.deepEqual(scaleLog([1, 1], [0, 1], nice).domain, [0.5, 2])
})

test('format writes -0 as 0', () => {
  assert.equal(scaleLinear([0, 1], [0, 1]).format(-0), '0')
})

test('scaleLog throws a RangeError naming a domain that holds 0 or a negative', () => {
  for (const domain of [
    [0, 10],
    [-1, 10],
    [1, 0],
    [-8, -2],
    [1, NaN],
  ]) {
    assert.throws(
      () => scaleLog(domain, [0, 1]),
      (error) =>
        error instanceof RangeError &&
        error.message.includes(`[${domain.join(', ')}]`),
      String(domain),
    )
  }
})

test('a zero-width domain maps to the middle of the range, never NaN', () => {
  for (const scale of [
    scaleLinear([3, 3], [10, 30]),
    scaleLog([4, 4], [10, 30]),
    scaleTime([day('2026-03-01'), day('2026-03-01')], [10, 30]),
  ]) {
    const [value] = scale.domain
    assert.equal(scale(value), 20)
    assert.deepEqual(scale.ticks(), [value])
    assert.ok(!Number.isNaN(+scale.invert(20)))
  }
  assert.equal(scaleLinear([0, 1], [5, 5])(0.5), 5)
  assert.equal(scaleLinear([0, 1], [5, 5]).invert(5), 0)
})

test('a scale is frozen: an axis passes its own ticks and changes nothing', () => {
  const scale = scaleLinear([0, 1], [0, 1])
  assert.throws(() => (scale.ticks = () => []), TypeError)
  assert.throws(() => scale.domain.push(2), TypeError)
  assert.throws(() => (scale.range[0] = 9), TypeError)
})

test('scaleBand places each key in its band and returns NaN for another', () => {
  const band = scaleBand(['a', 'b', 'c'], [0, 310], { padding: 0.1 })
  near(band.bandwidth, 90, 'bandwidth')
  near(band('a'), 10, 'a')
  near(band('b'), 110, 'b')
  near(band('c'), 210, 'c')
  assert.ok(Number.isNaN(band('d')))
  const back = scaleBand(['a', 'b'], [200, 0], { padding: 0 })
  assert.equal(back.bandwidth, 100)
  assert.deepEqual([back('a'), back('b')], [100, 0])
  assert.deepEqual(scaleBand(['a'], [0, 10]).keys, ['a'])
  assert.throws(() => band.keys.push('z'), TypeError)
})

const LINEAR = [
  [0, 100],
  [0, 1],
  [0, 0.3],
  [-1, 1],
  [-250, 730],
  [1234, 98765],
  [3, 3.5],
  [100, 0],
]
const LOG = [
  [1, 10],
  [0.5, 8],
  [1, 1000],
  [3, 700],
  [1, 100000],
  [0.001, 1e6],
  [100, 1],
]
const TIME = [
  ['2026-03-04', '2026-03-12'],
  ['2026-01-01', '2026-02-20'],
  ['2026-01-01', '2026-12-31'],
  ['2025-11-17', '2026-08-02'],
  ['2020-01-01', '2026-12-31'],
  ['1950-06-15', '2026-12-31'],
  ['2026-12-31', '2026-01-01'],
]
const FORMATS = [
  ['en-GB', 1234567.891, '2026-03-04'],
  ['de-DE', 1234567.891, '2026-03-04'],
  ['en-GB', 0.30000000000000004, '2026-09-09'],
  ['en-GB', -0.0005, '1999-12-31'],
]

const list = (values, one) => values.map(one).join(' ')
const iso = (date) => date.toISOString().slice(0, 10)

const golden = {
  ...Object.fromEntries(
    LINEAR.map((d) => [
      `linear [${d.join(', ')}]`,
      list(scaleLinear(d, [0, 1]).ticks(), String),
    ]),
  ),
  ...Object.fromEntries(
    LOG.map((d) => [
      `log [${d.join(', ')}]`,
      list(scaleLog(d, [0, 1]).ticks(), String),
    ]),
  ),
  ...Object.fromEntries(
    TIME.map((d) => [
      `time [${d.join(', ')}]`,
      list(scaleTime(d.map(day), [0, 1]).ticks(), iso),
    ]),
  ),
  ...Object.fromEntries(
    FORMATS.flatMap(([locale, number, date]) => [
      [
        `format ${locale} linear ${number}`,
        scaleLinear([0, 1], [0, 1], { locale }).format(number),
      ],
      [
        `format ${locale} time ${date}`,
        scaleTime([day(date), day(date)], [0, 1], { locale }).format(day(date)),
      ],
    ]),
  ),
}

test('ticks and formats are the golden fixture', (t) => {
  t.assert.fileSnapshot(
    `${JSON.stringify(golden, null, 2)}\n`,
    join(import.meta.dirname, 'expected/scales.json'),
    { serializers: [(value) => value] },
  )
})

test('ticks sit inside the domain, ascending, on the steps stated', () => {
  const inside = (ticks, lo, hi) =>
    ticks.every((v, i) => v >= lo && v <= hi && (i === 0 || v > ticks[i - 1]))
  for (const d of LINEAR) {
    const ticks = scaleLinear(d, [0, 1]).ticks()
    assert.ok(ticks.length >= 2, `linear ${d}`)
    assert.ok(inside(ticks, Math.min(...d), Math.max(...d)), `linear ${d}`)
    const step = Number((ticks[1] - ticks[0]).toPrecision(9))
    const [mantissa] = step.toExponential().split('e')
    assert.ok(['1', '2', '5'].includes(mantissa), `step ${step} of ${d}`)
    assert.ok(
      ticks.every((v) => Math.abs(v / step - Math.round(v / step)) < 1e-9),
    )
  }
  for (const d of LOG) {
    const [lo, hi] = [Math.min(...d), Math.max(...d)]
    const ticks = scaleLog(d, [0, 1]).ticks()
    assert.ok(inside(ticks, lo, hi), `log ${d}`)
    const allowed = Math.log10(hi / lo) <= 3 ? ['1', '2', '5'] : ['1']
    assert.ok(
      ticks.every((v) => allowed.includes(v.toExponential().split('e')[0])),
      `log ${d}`,
    )
  }
  for (const d of TIME) {
    const [lo, hi] = d.map(day).sort((a, b) => a - b)
    const ticks = scaleTime(d.map(day), [0, 1]).ticks()
    assert.ok(ticks.length > 0, `time ${d}`)
    assert.ok(inside(ticks, lo, hi), `time ${d}`)
    assert.ok(
      ticks.every((v) => +v % 864e5 === 0),
      'a UTC day start',
    )
  }
})

test("ticks read the copied domain, not the caller's Dates", () => {
  const from = day('2026-01-01')
  const scale = scaleTime([from, day('2026-12-31')], [0, 1])
  const before = scale.ticks()
  from.setUTCFullYear(1990)
  assert.deepEqual(scale.ticks(), before)
})

test('the default locale is en-GB', () => {
  assert.equal(scaleLinear([0, 1], [0, 1]).format(1234.5), '1,234.5')
  assert.equal(
    scaleTime([day('2026-03-04'), day('2026-03-05')], [0, 1]).format(
      day('2026-03-04'),
    ),
    '04/03/2026',
  )
})
