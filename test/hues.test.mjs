// The ten categorical hue roles: each dot and line reads on every ground, each
// ink reads on its fill, and neighbouring hues tell apart, in light and dark.
// Resolves each role from tokens.css through tokens.mjs.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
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

const theme = readFileSync(
  join(import.meta.dirname, '../packages/library-ui/src/css/theme.css'),
  'utf8',
)
const hues = Array.from({ length: 10 }, (_, i) => i + 1)
const parts = ['fill', 'line', 'ink', 'dot']
const role = (n, part) => `--mc-hue-${n}-${part}`
const bands = { light: [0.43, 0.78], dark: [0.48, 0.7] }
const modes = [
  ['light', false],
  ['dark', true],
]
const colour = (n, part, dark) => resolve(`var(${role(n, part)})`, dark)
// Neighbours in the fixed order, the last beside the first.
const neighbours = hues.map((n) => [n, (n % hues.length) + 1])

test('each hue has a fill, line, ink and dot in tokens.css and in the Tailwind theme', () => {
  assert.deepEqual(
    [...tokens.matchAll(/^\s*(--mc-hue-[\w-]+):/gm)].map((m) => m[1]),
    hues.flatMap((n) => parts.map((part) => role(n, part))),
  )
  for (const n of hues) {
    for (const part of parts) {
      assert.ok(
        theme.includes(`--color-mc-hue-${n}-${part}: var(${role(n, part)});`),
        `${role(n, part)} is not in theme.css`,
      )
    }
  }
})

test('hues 1 to 3 are the dots of series 1 to 3, and each line is its dot', () => {
  for (const [, dark] of modes) {
    for (const n of hues) {
      assert.deepEqual(colour(n, 'line', dark), colour(n, 'dot', dark))
    }
    for (const n of [1, 2, 3]) {
      assert.deepEqual(
        colour(n, 'dot', dark),
        resolve(`var(--mc-series-${n})`, dark),
      )
    }
  }
})

test('each dot and line holds 3:1 on the ground, the card and the surface, in light and dark', () => {
  for (const [mode, dark] of modes) {
    for (const n of hues) {
      for (const part of ['dot', 'line']) {
        for (const ground of ['ground', 'card', 'surface']) {
          const ratio = contrast(
            colour(n, part, dark),
            resolve(`var(--mc-${ground})`, dark),
          )
          assert.ok(
            ratio >= 3,
            `${role(n, part)} on ${ground} in ${mode} is ${ratio.toFixed(2)}:1`,
          )
        }
      }
    }
  }
})

test('each ink holds 4.5:1 on its fill, and each fill stands 1.15:1 off the card, in light and dark', () => {
  for (const [mode, dark] of modes) {
    const card = resolve('var(--mc-card)', dark)
    for (const n of hues) {
      const fill = colour(n, 'fill', dark)
      const ratio = contrast(colour(n, 'ink', dark), fill)
      assert.ok(
        ratio >= 4.5,
        `hue ${n} ink on its fill in ${mode} is ${ratio.toFixed(2)}:1`,
      )
      const off = contrast(fill, card)
      assert.ok(
        off >= 1.15,
        `hue ${n} fill in ${mode} is ${off.toFixed(2)}:1 off the card`,
      )
    }
  }
})

test('each dot sits in its mode’s OKLCH lightness band at 0.10 chroma or more, and its fill, ink and dot keep one hue within 12°', () => {
  for (const [mode, dark] of modes) {
    const [lo, hi] = bands[mode]
    for (const n of hues) {
      const [l, chroma, hue] = oklch(colour(n, 'dot', dark))
      assert.ok(
        l >= lo && l <= hi,
        `${role(n, 'dot')} in ${mode} has lightness ${l.toFixed(3)}, outside ${lo} to ${hi}`,
      )
      assert.ok(
        chroma >= 0.1,
        `${role(n, 'dot')} in ${mode} has chroma ${chroma.toFixed(3)}`,
      )
      for (const part of ['fill', 'ink']) {
        const d = Math.abs(oklch(colour(n, part, dark))[2] - hue) % 360
        assert.ok(
          Math.min(d, 360 - d) <= 12,
          `${role(n, part)} in ${mode} is ${Math.min(d, 360 - d).toFixed(1)}° from its dot`,
        )
      }
    }
  }
})

test('neighbouring dots stay 8 apart under protan and deutan simulation and 15 apart unsimulated, in light and dark', () => {
  for (const [mode, dark] of modes) {
    for (const [a, b] of neighbours) {
      const [ra, rb] = [
        linear(colour(a, 'dot', dark)),
        linear(colour(b, 'dot', dark)),
      ]
      const normal = deltaE(ra, rb)
      assert.ok(
        normal >= 15,
        `hues ${a} and ${b} in ${mode} are ${normal.toFixed(1)} apart`,
      )
      for (const [kind, matrix] of Object.entries(machado)) {
        const apart = deltaE(simulate(ra, matrix), simulate(rb, matrix))
        assert.ok(
          apart >= 8,
          `hues ${a} and ${b} under ${kind} in ${mode} are ${apart.toFixed(1)} apart`,
        )
      }
    }
  }
})
