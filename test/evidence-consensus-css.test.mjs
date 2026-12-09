// The footer lockup places its mark and wordmark from the stylesheet alone, so the
// stylesheet has to say what the geometry does.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { URL } from 'node:url'
import {
  LOCKUP_MARK_BOX,
  LOCKUP_VIEWBOX,
  WORDMARK_VIEWBOX,
} from '../packages/library-ui/dist/glyphs/marks/geometry.js'

const css = readFileSync(
  new URL('../packages/library-ui/src/css/styles.css', import.meta.url),
  'utf8',
).replace(/\/\*[^]*?\*\//g, '')

/** The declarations of the rule whose selector is exactly `selector`. */
const rule = (selector) => {
  const escaped = selector.replace(/[.]/g, '\\.')
  const match = new RegExp(
    `(?<=[{}]\\s*)${escaped}\\s*\\{([^}]*)\\}`,
    'm',
  ).exec(css)
  assert.ok(match, `${selector} has a rule`)
  return Object.fromEntries(
    match[1]
      .split(';')
      .map((d) => d.split(':').map((part) => part.trim()))
      .filter(([name]) => name),
  )
}

const numbers = (viewBox) => viewBox.split(' ').map(Number)
const [, , lockupWidth, lockupHeight] = numbers(LOCKUP_VIEWBOX)
const [wordmarkX, , wordmarkWidth] = numbers(WORDMARK_VIEWBOX)

/** A percentage the stylesheet states, within what its six decimals can say. */
const percent = (declared, part, whole, what) => {
  assert.match(declared, /^[\d.]+%$/, `${what} is a literal percentage`)
  assert.ok(
    Math.abs(parseFloat(declared) - (part / whole) * 100) < 1e-5,
    `${what} is ${declared}, not ${(part / whole) * 100}%`,
  )
}

test("the lockup keeps the geometry's aspect ratio", () => {
  assert.equal(
    rule('.mc-evidence-consensus')['aspect-ratio'],
    `${lockupWidth} / ${lockupHeight}`,
  )
})

test("the mark's box is the geometry's share of the lockup", () => {
  const box = rule('.mc-evidence-consensus-mark')
  percent(box.left, LOCKUP_MARK_BOX.x, lockupWidth, 'left')
  percent(box.top, LOCKUP_MARK_BOX.y, lockupHeight, 'top')
  percent(box.width, LOCKUP_MARK_BOX.width, lockupWidth, 'width')
  percent(box.height, LOCKUP_MARK_BOX.height, lockupHeight, 'height')
})

test("the wordmark's box is the geometry's share of the lockup", () => {
  const box = rule('.mc-evidence-consensus-wordmark')
  percent(box.left, wordmarkX, lockupWidth, 'left')
  percent(box.width, wordmarkWidth, lockupWidth, 'width')
  assert.equal(box.top, '0')
  assert.equal(box.height, '100%')
})
