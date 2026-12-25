// The table an analysis runs on, derived from a page's studies and rows.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { modelTable, runTerms } from '@metacensus/library-ui'

const terms = runTerms({ report: () => {} })
const number = (n) => ({
  kind: 'Number',
  text: '',
  number: n,
  flag: false,
  missing: '',
})
const missing = {
  kind: 'Missing',
  text: '',
  number: '',
  flag: false,
  missing: 'not_reported',
}
const row = (id, up, all) => ({
  id,
  cells: [
    { field: 'up', values: up === undefined ? [] : [up] },
    { field: 'all', values: all === undefined ? [] : [all] },
  ],
})
const rows = new Map(
  [
    row('a1', number('3'), number('40')),
    row('a2', number('0'), number('38')),
    row('b1', number('5'), number('60')),
    row('b2', missing, number('61')),
  ].map((r) => [r.id, r]),
)
const counts = { events: 'up', total: 'all' }
const study = (paperId, exposedRowId, comparatorRowId) => ({
  paperId,
  exposedRowId,
  comparatorRowId,
})

test('one row per study in the order given, with counts and row ids', () => {
  const table = modelTable({
    studies: [study('p2', 'b1', 'b2'), study('p1', 'a1', 'a2')],
    rows,
    counts,
    terms,
  })
  assert.deepEqual(
    table.map((t) => t.paperId),
    ['p2', 'p1'],
  )
  assert.deepEqual(table[1], {
    paperId: 'p1',
    exposed: { rowId: 'a1', events: '3', total: '40' },
    comparator: { rowId: 'a2', events: '0', total: '38' },
  })
})

test('a missing row or an empty cell reads as missing, not zero', () => {
  const [t] = modelTable({
    studies: [study('p', 'b1', 'b2')],
    rows,
    counts,
    terms,
  })
  assert.equal(t.comparator.events, undefined)
  assert.equal(t.comparator.total, '61')
  const [, gone] = modelTable({
    studies: [study('p', 'b1', 'b2'), study('q', 'a1', 'nowhere')],
    rows,
    counts,
    terms,
  })
  assert.deepEqual(gone.comparator, {
    rowId: 'nowhere',
    events: undefined,
    total: undefined,
  })
  const [empty] = modelTable({
    studies: [study('r', 'e', 'e')],
    rows: new Map([['e', row('e')]]),
    counts,
    terms,
  })
  assert.equal(empty.exposed.events, undefined)
})

test('the counts name the fields read', () => {
  const [t] = modelTable({
    studies: [study('p', 'a1', 'a2')],
    rows,
    counts: { events: 'all', total: 'up' },
    terms,
  })
  assert.deepEqual(t.exposed, { rowId: 'a1', events: '40', total: '3' })
})

test('whitespace text and a cell of several values read as missing', () => {
  const text = (t) => ({ ...number(''), kind: 'Text', text: t })
  const odd = new Map([
    [
      'w',
      {
        id: 'w',
        cells: [
          { field: 'up', values: [text('  ')] },
          { field: 'all', values: [number('1'), number('2')] },
        ],
      },
    ],
  ])
  const [t] = modelTable({
    studies: [study('p', 'w', 'w')],
    rows: odd,
    counts,
    terms,
  })
  assert.equal(t.exposed.events, undefined)
  assert.equal(t.exposed.total, undefined)
})
