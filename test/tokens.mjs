// Reads packages/library-ui/src/css/tokens.css and resolves a value to the
// colour it paints in light or dark, as sRGB channels from 0 to 1 and an
// alpha, with the colour maths the token tests share.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export const tokens = readFileSync(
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

const fromHex = (hex) => {
  const full =
    hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex
  return [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
}

// OKLCH to gamma-encoded sRGB (Ottosson), clipped to the gamut.
const fromOklch = (l, c, h) => {
  const a = c * Math.cos((h * Math.PI) / 180)
  const b = c * Math.sin((h * Math.PI) / 180)
  const [lc, mc, sc] = [
    l + 0.3963377774 * a + 0.2158037573 * b,
    l - 0.1055613458 * a - 0.0638541728 * b,
    l - 0.0894841775 * a - 1.291485548 * b,
  ].map((v) => v ** 3)
  return [
    4.0767416621 * lc - 3.3077115913 * mc + 0.2309699292 * sc,
    -1.2684380046 * lc + 2.6097574011 * mc - 0.3413193965 * sc,
    -0.0041960863 * lc - 0.7034186147 * mc + 1.707614701 * sc,
  ].map((v) => {
    const x = Math.min(1, Math.max(0, v))
    return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055
  })
}

/** The colour `value` paints, `dark` choosing each `light-dark()` branch:
 *  `[r, g, b, alpha]`, each from 0 to 1. */
export const resolve = (value, dark) => {
  const v = value.trim()
  const ref = /^var\((--[\w-]+)\)$/.exec(v)
  if (ref) {
    const def = new RegExp(`^\\s*${ref[1]}:\\s*([^;]+?);`, 'm').exec(tokens)
    assert.ok(def, `${ref[1]} is not defined in tokens.css`)
    return resolve(def[1], dark)
  }
  if (/^#[\da-f]{3}([\da-f]{3})?$/i.test(v)) return [...fromHex(v), 1]
  if (v === 'transparent') return [0, 0, 0, 0]
  const fn = /^([\w-]+)\(([\s\S]*)\)$/.exec(v)
  assert.ok(fn, `cannot resolve ${v}`)
  if (fn[1] === 'oklch') {
    const [lch, alpha = '1'] = fn[2].split('/')
    const [l, c, h] = lch.trim().split(/\s+/).map(Number)
    return [...fromOklch(l, c, h), Number(alpha)]
  }
  const args = split(fn[2])
  if (fn[1] === 'light-dark') return resolve(args[dark ? 1 : 0], dark)
  if (fn[1] === 'color-mix') {
    const [x, px] = args[1].split(/\s+(?=[\d.]+%$)/)
    const [a, b] = [resolve(x, dark), resolve(args[2], dark)]
    const w = parseFloat(px) / 100
    return a.map((channel, i) => channel * w + b[i] * (1 - w))
  }
  throw new Error(`cannot resolve ${v}`)
}

/** An sRGB colour as `#rrggbb`, each channel rounded to a byte. */
export const hex = (rgb) =>
  `#${rgb
    .slice(0, 3)
    .map((c) =>
      Math.round(c * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`

export const linear = (rgb) =>
  rgb
    .slice(0, 3)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
const luminance = (rgb) => {
  const [r, g, b] = linear(rgb)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** WCAG contrast between two opaque colours. */
export const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Linear sRGB to OKLab (Ottosson). */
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
/** A colour's OKLCH lightness, chroma and hue in degrees. */
export const oklch = (rgb) => {
  const [l, a, b] = oklab(linear(rgb))
  return [l, Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360]
}
/** OKLab distance ×100 between two colours in linear sRGB. */
export const deltaE = (a, b) =>
  100 * Math.hypot(...oklab(a).map((v, i) => v - oklab(b)[i]))

// Machado, Oliveira and Fernandes 2009, severity 1, on linear sRGB.
export const machado = {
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
export const simulate = (rgb, matrix) =>
  matrix.map((row) =>
    Math.min(
      1,
      Math.max(
        0,
        row.reduce((sum, k, i) => sum + k * rgb[i], 0),
      ),
    ),
  )
