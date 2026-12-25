// A hover rule applies where a pointer can hover and rest on a control. On a touch
// screen it would stay lit after a tap, so every `:hover` in styles.css sits under
// `(hover: hover) and (pointer: fine)`.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { URL } from 'node:url'

const css = readFileSync(
  new URL('../packages/library-ui/src/css/styles.css', import.meta.url),
  'utf8',
).replace(/\/\*[^]*?\*\//g, '')

/** Each `:hover` in the stylesheet with the at-rules that hold it. */
function hovers() {
  const found = []
  const open = []
  let start = 0
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') {
      open.push(css.slice(start, i).trim())
      start = i + 1
    } else if (css[i] === '}') {
      const prelude = open.pop()
      const body = css.slice(start, i)
      if (prelude.startsWith('@')) {
        // an at-rule's own text, not its children
      } else if (prelude.includes(':hover')) {
        found.push({
          selector: prelude,
          within: open.filter((p) => p.startsWith('@media')),
        })
      }
      void body
      start = i + 1
    } else if (css[i] === ';') {
      start = i + 1
    }
  }
  return found
}

test('every :hover rule sits under (hover: hover) and (pointer: fine)', () => {
  const found = hovers()
  assert.ok(found.length > 20, 'the scan reads the stylesheet')
  const loose = found.filter(
    ({ within }) =>
      !within.some(
        (m) => m.includes('(hover: hover)') && m.includes('(pointer: fine)'),
      ),
  )
  assert.deepEqual(
    loose.map((r) => r.selector),
    [],
  )
})

test('a hover rule never lights a disabled control', () => {
  const lit = hovers().filter(
    ({ selector }) =>
      /^\.mc-(button|toggle|segment|chip-remove|search-clear|create-button-action|value-control-trigger)/.test(
        selector,
      ) && !/:not\(|:where\(|\[data-/.test(selector),
  )
  assert.deepEqual(
    lit.map((r) => r.selector),
    [],
  )
})
