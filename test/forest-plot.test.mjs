// ForestPlot's `format` and `renderValue`, rendered on the server against the built package.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ForestPlot } from '@metacensus/library-ui'

const studies = [
  { key: 'a', label: 'Alpha', estimate: 0.6, low: 0.4, high: 0.9, weight: 0.4 },
  { key: 'b', label: 'Beta', estimate: 1.4, low: 0.9, high: 2.2 },
]
const pooled = {
  key: 'pooled',
  label: 'Pooled',
  estimate: 0.9,
  low: 0.6,
  high: 1.3,
}
const draw = (props) =>
  renderToStaticMarkup(
    h(ForestPlot, {
      label: 'L',
      measure: 'RR',
      studies,
      pooled,
      initialWidth: 800,
      ...props,
    }),
  )

test('without the props the plot prints its en-GB defaults', () => {
  const html = draw({})
  assert.match(html, /0\.60 \(0\.40–0\.90\)/)
  assert.match(html, /40\.0%/)
  assert.doesNotMatch(html, /foreignObject/)
})

test('format writes every printed number: the cells, the table and the words', () => {
  const html = draw({ format: (n) => `#${n.toFixed(1)}#` })
  assert.match(html, /#0\.6# \(#0\.4#–#0\.9#\)/)
  assert.match(html, /#0\.4#<\/td>/)
  assert.match(html, /#0\.4# to #0\.9#/)
  assert.doesNotMatch(html, /0\.60|40\.0%/)
})

test('renderValue draws each printed value, given the key, the column and the text', () => {
  const calls = []
  const html = draw({
    renderValue: (key, column, text) => {
      calls.push([key, column, text])
      return h('b', { 'data-cell': `${key}-${column}` }, text)
    },
  })
  assert.deepEqual(
    calls.filter(([key]) => key === 'a'),
    [
      ['a', 'estimate', '0.60'],
      ['a', 'interval', '0.40–0.90'],
      ['a', 'weight', '40.0%'],
    ],
  )
  assert.deepEqual(
    calls.filter(([key]) => key === 'b').map((c) => c[1]),
    ['estimate', 'interval'],
  )
  assert.deepEqual(
    calls.filter(([key]) => key === 'pooled').map((c) => c[1]),
    ['estimate', 'interval'],
  )
  assert.match(html, /<b data-cell="a-weight">40\.0%<\/b>/)
})

test('renderValue receives the text format wrote', () => {
  const seen = []
  draw({
    format: (n) => n.toFixed(3),
    renderValue: (_k, c, text) => (seen.push([c, text]), text),
  })
  assert.deepEqual(seen[0], ['estimate', '0.600'])
  assert.deepEqual(seen[1], ['interval', '0.400–0.900'])
})

test('format is given the column of each number, so a weight can stay a percentage', () => {
  const seen = new Set()
  const html = draw({
    studies: [studies[0]],
    pooled: { ...pooled, prediction: [0.3, 1.9] },
    format: (n, column) => (
      seen.add(column),
      column === 'weight' ? `${n * 100}pc` : n.toFixed(1)
    ),
  })
  assert.deepEqual([...seen].sort(), [
    'estimate',
    'interval',
    'prediction',
    'weight',
  ])
  assert.match(html, /40pc/)
  assert.match(html, /0\.3 to 1\.9/)
})
