// The chart series roles: each reads on every ground, and any two tell apart.
// Reads packages/library-ui/src/css/tokens.css and resolves each role to hex.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const tokens = readFileSync(
  join(import.meta.dirname, '../packages/library-ui/src/css/tokens.css'),
  'utf8',
)

const split = (args) => {
  const parts = []
  let depth = 0
  let from = 0
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '(') depth++
    if (args[i] === ')') depth--
    if (args[i] === ',' && depth === 0) {
      parts.push(args.slice(from, i).trim())
      from = i + 1
    }
  }
  return [...parts, args.slice(from).trim()]
}
const resolve = (value, dark) => {
  const v = value.trim()
  const ref = /^var\((--[\w-]+)\)$/.exec(v)
  if (ref) {
    const def = new RegExp(`^\\s*${ref[1]}:\\s*([^;]+?);`, 'm').exec(tokens)
    assert.ok(def, `${ref[1]} is not defined in tokens.css`)
    return resolve(def[1], dark)
  }
  const fn = /^([\w-]+)\(([\s\S]*)\)$/.exec(v)
  if (!fn)
    return /^#[\da-f]{3}$/i.test(v)
      ? `#${[...v.slice(1)].map((c) => c + c).join('')}`
      : v
  const args = split(fn[2])
  if (fn[1] === 'light-dark') return resolve(args[dark ? 1 : 0], dark)
  if (fn[1] === 'color-mix') {
    const [x, px] = args[1].split(/\s+(?=[\d.]+%$)/)
    const colours = [resolve(x, dark), resolve(args[2].split(/\s+/)[0], dark)]
    const w = parseFloat(px) / 100
    const channel = (i) =>
      Math.round(
        parseInt(colours[0].slice(i, i + 2), 16) * w +
          parseInt(colours[1].slice(i, i + 2), 16) * (1 - w),
      )
        .toString(16)
        .padStart(2, '0')
    return `#${channel(1)}${channel(3)}${channel(5)}`
  }
  throw new Error(`cannot resolve ${v}`)
}

const linear = (hex) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
const luminance = (hex) => {
  const [r, g, b] = linear(hex)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

// Linear sRGB to OKLab (Ottosson).
const oklab = ([r, g, b]) => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}
const deltaE = (a, b) =>
  100 * Math.hypot(...oklab(a).map((v, i) => v - oklab(b)[i]))
const chroma = (hex) => {
  const [, a, b] = oklab(linear(hex))
  return Math.hypot(a, b)
}

// Machado, Oliveira and Fernandes 2009, severity 1, on linear sRGB.
const machado = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
}
const simulate = (rgb, matrix) =>
  matrix.map((row) =>
    Math.min(
      1,
      Math.max(
        0,
        row.reduce((sum, k, i) => sum + k * rgb[i], 0),
      ),
    ),
  )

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
    assert.equal(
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
      const [l] = oklab(linear(colour))
      assert.ok(
        l >= lo && l <= hi,
        `${name} in ${mode} has lightness ${l.toFixed(3)}, outside ${lo} to ${hi}`,
      )
      assert.ok(
        chroma(colour) >= 0.1,
        `${name} in ${mode} has chroma ${chroma(colour).toFixed(3)}`,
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
