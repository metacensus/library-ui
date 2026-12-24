// The tint-fill pairs: in dark each family keeps one hue and every family one
// lightness, so the tones read as one set, and each ink reads on its fill.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contrast, oklch, resolve } from './tokens.mjs'

const families = ['purple', 'grey', 'red', 'blue', 'gold']
const pair = (family, dark) => ({
  fill: resolve(`var(--mc-tint-${family}-fill)`, dark),
  ink: resolve(`var(--mc-tint-${family}-ink)`, dark),
})
const hueApart = (a, b) => {
  const d = Math.abs(a - b) % 360
  return Math.min(d, 360 - d)
}
const spread = (values) => Math.max(...values) - Math.min(...values)

test('each family’s dark fill and ink sit within 1° of one hue', () => {
  for (const family of families) {
    const { fill, ink } = pair(family, true)
    const apart = hueApart(oklch(fill)[2], oklch(ink)[2])
    assert.ok(apart <= 1, `${family} is ${apart.toFixed(2)}° apart`)
  }
})

test('the dark fills share a lightness within 0.01, and so do the dark inks', () => {
  for (const part of ['fill', 'ink']) {
    const lightness = families.map(
      (family) => oklch(pair(family, true)[part])[0],
    )
    assert.ok(
      spread(lightness) <= 0.01,
      `the ${part}s' lightness spans ${lightness.map((l) => l.toFixed(3)).join(', ')}`,
    )
  }
})

test('each ink holds 4.5:1 on its fill in light and dark', () => {
  for (const dark of [false, true]) {
    for (const family of families) {
      const { fill, ink } = pair(family, dark)
      const ratio = contrast(ink, fill)
      assert.ok(
        ratio >= 4.5,
        `${family} in ${dark ? 'dark' : 'light'} is ${ratio.toFixed(2)}:1`,
      )
    }
  }
})

test('each dark fill stands 1.15:1 off the card', () => {
  const card = resolve('var(--mc-card)', true)
  for (const family of families) {
    const ratio = contrast(pair(family, true).fill, card)
    assert.ok(ratio >= 1.15, `${family} is ${ratio.toFixed(2)}:1 off the card`)
  }
})
