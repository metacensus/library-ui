// The chart series roles: each reads on every ground, and any two tell apart.
// Resolves each role from tokens.css through tokens.mjs.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  contrast,
  deltaE,
  linear,
  machado,
  oklch,
  resolve,
  simulate,
  tokens,
} from './tokens.mjs'

const series = [1, 2, 3].map((n) => `--mc-series-${n}`)
const bands = { light: [0.43, 0.77], dark: [0.48, 0.67] }
const modes = [
  ['light', false],
  ['dark', true],
]
const colours = (dark) =>
  series.map((name) => [name, resolve(`var(${name})`, dark)])
const pairs = (list) =>
  list.flatMap((a, i) => list.slice(i + 1).map((b) => [a, b]))

test('--mc-series is the first of three series roles', () => {
  assert.equal(
    /^\s*--mc-series:\s*([^;]+);/m.exec(tokens)[1],
    'var(--mc-series-1)',
  )
  for (const [, dark] of modes) {
    assert.deepEqual(
      resolve('var(--mc-series)', dark),
      resolve('var(--mc-series-1)', dark),
    )
  }
  assert.deepEqual(
    [...tokens.matchAll(/^\s*(--mc-series-[\w-]+):/gm)].map((m) => m[1]),
    series,
  )
})

test('each series holds 3:1 on the ground, the card and the surface, in light and dark', () => {
  for (const [mode, dark] of modes) {
    for (const [name, colour] of colours(dark)) {
      for (const ground of ['ground', 'card', 'surface']) {
        const on = resolve(`var(--mc-${ground})`, dark)
        const ratio = contrast(colour, on)
        assert.ok(
          ratio >= 3,
          `${name} on ${ground} in ${mode} is ${ratio.toFixed(2)}:1`,
        )
      }
    }
  }
})

test('each series sits in its mode’s OKLCH lightness band and at 0.10 chroma or more', () => {
  for (const [mode, dark] of modes) {
    const [lo, hi] = bands[mode]
    for (const [name, colour] of colours(dark)) {
      const [l, chroma] = oklch(colour)
      assert.ok(
        l >= lo && l <= hi,
        `${name} in ${mode} has lightness ${l.toFixed(3)}, outside ${lo} to ${hi}`,
      )
      assert.ok(
        chroma >= 0.1,
        `${name} in ${mode} has chroma ${chroma.toFixed(3)}`,
      )
    }
  }
})

test('any two series stay 8 apart under protan and deutan simulation and 15 apart unsimulated, in light and dark', () => {
  for (const [mode, dark] of modes) {
    for (const [[an, a], [bn, b]] of pairs(colours(dark))) {
      const [ra, rb] = [linear(a), linear(b)]
      const normal = deltaE(ra, rb)
      assert.ok(
        normal >= 15,
        `${an} and ${bn} in ${mode} are ${normal.toFixed(1)} apart`,
      )
      for (const [kind, matrix] of Object.entries(machado)) {
        const apart = deltaE(simulate(ra, matrix), simulate(rb, matrix))
        assert.ok(
          apart >= 8,
          `${an} and ${bn} under ${kind} in ${mode} are ${apart.toFixed(1)} apart`,
        )
      }
    }
  }
})
