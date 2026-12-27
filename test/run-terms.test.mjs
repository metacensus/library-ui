// How a run's terms read for a member, run against the built package.
import assert from 'node:assert/strict'
import console from 'node:console'
import { test } from 'node:test'
import {
  RUN_WORDS,
  runEntityName,
  runFieldNames,
  runTerms,
} from '@metacensus/library-ui'

const colour = {
  name: 'colour',
  entries: [
    { id: 'red', label: 'Red' },
    { id: 'crimson', label: 'Crimson' },
  ],
  retired: [
    { oldId: 'scarlet', reason: 'duplicate', replacedBy: 'crimson' },
    { oldId: 'maroon', reason: 'split', replacedBy: 'scarlet' },
    { oldId: 'a', reason: 'duplicate', replacedBy: 'b' },
    { oldId: 'b', reason: 'duplicate', replacedBy: 'a' },
    { oldId: 'gone', reason: 'erroneous', replacedBy: '' },
    { oldId: 'lost', reason: 'moved_to_field', replacedBy: 'nowhere' },
    { oldId: 'me', reason: 'duplicate', replacedBy: 'me' },
  ],
}

function reader(extra = {}) {
  const gaps = []
  const terms = runTerms({
    vocabularies: [colour],
    engineVersion: 'v1',
    report: (g) => gaps.push(g),
    ...extra,
  })
  return { terms, gaps }
}

const blank = {
  kind: 'Unspecified',
  text: '',
  number: '',
  flag: false,
  missing: '',
}
const val = (o) => ({ ...blank, ...o })
const term = (id, printed = '') =>
  val({ kind: 'Term', term: { vocabulary: 'colour', id, printed } })
const quantity = (q) =>
  val({
    kind: 'Quantity',
    quantity: { asPrinted: '', scale: '', value: '', ...q },
  })

test('a retired id reads as the live entry it became', () => {
  const { terms, gaps } = reader()
  assert.deepEqual(terms.entry('colour', 'scarlet'), {
    text: 'Crimson',
    id: 'crimson',
    status: 'listed',
    retired: { reason: 'duplicate', text: 'Duplicate of another entry' },
  })
  const two = terms.entry('colour', 'maroon')
  assert.equal(two.text, 'Crimson')
  assert.equal(two.status, 'listed')
  assert.equal(two.retired.text, 'Split into narrower entries')
  assert.deepEqual(gaps, [])
})

test('a retired cycle reads as retired and is reported once', () => {
  const { terms, gaps } = reader()
  const read = terms.entry('colour', 'a')
  assert.equal(read.text, 'Retired term')
  assert.equal(read.status, 'retired')
  terms.entry('colour', 'a')
  assert.deepEqual(gaps, [
    { family: 'entry', word: 'a', vocabulary: 'colour', engineVersion: 'v1' },
  ])
})

test('a retired id with no replacement reads as retired and is reported', () => {
  const { terms, gaps } = reader()
  assert.equal(terms.entry('colour', 'gone').text, 'Retired term')
  assert.deepEqual(gaps, [
    {
      family: 'entry',
      word: 'gone',
      vocabulary: 'colour',
      engineVersion: 'v1',
    },
  ])
})

test('an unknown id or vocabulary reads as unknown and is reported once', () => {
  const { terms, gaps } = reader()
  assert.equal(terms.entry('colour', 'violet').text, 'Unknown term')
  assert.equal(terms.entry('shape', 'round').text, 'Unknown term')
  terms.entry('colour', 'violet')
  assert.equal(gaps.length, 2)
  assert.equal(gaps[1].vocabulary, 'shape')
})

test('a pending request reads as its printed label and is no gap', () => {
  const { terms, gaps } = reader()
  assert.equal(terms.value(term('', 'rose')), 'rose')
  assert.equal(terms.value(term('')), 'Not yet in the list')
  assert.equal(terms.entry('colour', '').text, 'Not yet in the list')
  assert.equal(terms.entry('colour', '').status, 'pending')
  assert.deepEqual(gaps, [])
})

test('with the vocabularies not read, a term reads as printed and nothing is reported', () => {
  const gaps = []
  const terms = runTerms({ report: (g) => gaps.push(g) })
  assert.equal(terms.value(term('red', 'rojo')), 'rojo')
  assert.equal(terms.value(term('red')), 'Unknown term')
  assert.equal(terms.entry('colour', 'red').status, 'unread')
  assert.deepEqual(gaps, [])
})

test('each kind of Value reads as text, never as an id', () => {
  const { terms } = reader()
  assert.equal(terms.value(val({ kind: 'Text', text: 'hello' })), 'hello')
  assert.equal(terms.value(val({ kind: 'Number', number: '12.50' })), '12.50')
  assert.equal(terms.value(val({ kind: 'Flag', flag: true })), 'Yes')
  assert.equal(terms.value(val({ kind: 'Flag', flag: false })), 'No')
  assert.equal(terms.value(term('red', 'rojo')), 'Red')
  assert.equal(terms.value(term('red', 'rojo'), { term: 'printed' }), 'rojo')
  assert.equal(terms.value(term('red'), { term: 'printed' }), 'Red')
  assert.equal(terms.value(term('scarlet')), 'Crimson')
  assert.equal(
    terms.value(val({ kind: 'Missing', missing: 'not_reported' })),
    'Not reported',
  )
  assert.equal(terms.value(val({ kind: 'Missing' })), 'Not given')
  assert.equal(terms.value(blank), '')
})

test('a quantity reads as printed, by its bounds, or by value', () => {
  const { terms } = reader()
  assert.equal(
    terms.value(quantity({ asPrinted: '33.3%', value: '0.333' })),
    '33.3%',
  )
  const lower = { asPrinted: '', value: '1.2' }
  const upper = { asPrinted: '3.4%', value: '3.4' }
  assert.equal(terms.value(quantity({ lower, upper })), '1.2–3.4%')
  assert.equal(terms.value(quantity({ lower })), '≥ 1.2')
  assert.equal(terms.value(quantity({ upper })), '≤ 3.4%')
  assert.equal(terms.value(quantity({ value: '7' })), '7')
})

test('field names drop their own entity prefix where they stay distinct and read underscores as spaces', () => {
  assert.deepEqual(
    runFieldNames('colour', ['colour.shade_name', 'hue_angle', 'other.shade']),
    ['shade name', 'hue angle', 'other.shade'],
  )
  assert.deepEqual(
    runFieldNames('colour', ['colour.shade_name', 'shade_name']),
    ['colour.shade name', 'shade name'],
  )
})

test('runFieldNames gives no two fields of a table the same name, even where a space made them alike', () => {
  assert.deepEqual(runFieldNames('sample', ['sample.batch no', 'batch_no']), [
    'sample.batch no',
    'batch no',
  ])
})

test('runFieldNames returns distinct names where spacing and trimming would alike them', () => {
  const cases = [
    { table: 'sample', fields: ['a_b', 'a b'], names: ['a_b', 'a b'] },
    {
      table: 'sample',
      fields: ['sample.x', 'sample.x_'],
      names: ['sample.x', 'sample.x_'],
    },
    {
      table: 's',
      fields: ['s.a b', 'a_b', 's.a_b'],
      names: ['s.a b', 'a b', 's.a_b'],
    },
  ]
  for (const { table, fields, names } of cases) {
    const got = runFieldNames(table, fields)
    assert.deepEqual(got, names, fields.join(', '))
    assert.equal(new Set(got).size, got.length, fields.join(', '))
  }
})

test('runFieldNames strips a table name as fieldDisplayNames does where no returned names collide', () => {
  assert.deepEqual(runFieldNames('sample', ['sample.batch_no', 'sample.id']), [
    'batch no',
    'id',
  ])
})

test('an entity name reads underscores as spaces and is trimmed', () => {
  assert.equal(runEntityName('colour_batch'), 'colour batch')
  assert.deepEqual(runFieldNames('colour', ['colour._shade_']), ['shade'])
  assert.equal(runEntityName('_colour_batch_'), 'colour batch')
})

test('every fixed word reads as the table says; an unlisted one reads unknown and is reported', () => {
  const { terms, gaps } = reader()
  const readers = {
    mode: (w) => terms.mode({ name: 'f', mode: w }),
    reviewKind: terms.reviewKind,
    retiredReason: terms.retiredReason,
    certainty: terms.certainty,
  }
  for (const [family, { writtenFor, words }] of Object.entries(RUN_WORDS)) {
    assert.notEqual(writtenFor, '', family)
    for (const [word, text] of Object.entries(words))
      assert.equal(readers[family](word), text, `${family} ${word}`)
    assert.equal(readers[family]('nonesuch'), 'Unknown')
  }
  assert.deepEqual(
    gaps.map((g) => g.family),
    ['mode', 'reviewKind', 'retiredReason', 'certainty'],
  )
  assert.ok(
    gaps.every((g) => g.word === 'nonesuch' && g.engineVersion === 'v1'),
  )
  assert.equal(RUN_WORDS.certainty.words.Missing, 'Abstained')
  assert.equal(terms.certainty(''), 'Not recorded')
  assert.equal(terms.mode({ name: 'f', mode: '' }), '')
  assert.equal(
    terms.mode({ name: 'f', mode: 'nonesuch', computed: {} }),
    RUN_WORDS.mode.words.computed,
  )
  assert.equal(terms.mode({ name: 'f', mode: 'constructor' }), 'Unknown')
})

test('a chain into an id the vocabulary lacks, and a self-cycle, read as retired and are reported', () => {
  const { terms, gaps } = reader()
  assert.equal(terms.entry('colour', 'lost').text, 'Retired term')
  assert.equal(terms.entry('colour', 'me').text, 'Retired term')
  assert.deepEqual(
    gaps.map((g) => g.word),
    ['lost', 'me'],
  )
})

test('the default reporter is console.warn, once per family, vocabulary and word for a reader', () => {
  const warns = []
  const original = console.warn
  console.warn = (m) => warns.push(m)
  try {
    const a = runTerms({})
    a.reviewKind('zzz')
    a.reviewKind('zzz')
    a.retiredReason('zzz')
  } finally {
    console.warn = original
  }
  assert.equal(warns.length, 2)
})

test('a conflict tier reads spaced and capitalised', () => {
  const { terms } = reader()
  assert.equal(terms.tier('some_tier'), 'Some tier')
  assert.equal(terms.tier(''), '')
})

test('a quantity adds its scale only where the paper gave no spelling', () => {
  const { terms } = reader()
  assert.equal(
    terms.value(quantity({ asPrinted: '5 mg', scale: 'some_scale' })),
    '5 mg',
  )
  assert.equal(
    terms.value(
      quantity({
        scale: 'some_scale',
        lower: { asPrinted: '1.2', value: '1.2' },
        upper: { asPrinted: '3.4', value: '3.4' },
      }),
    ),
    '1.2–3.4 (some scale)',
  )
  assert.equal(
    terms.value(quantity({ scale: 'some_scale', value: '7' })),
    '7 (some scale)',
  )
  assert.equal(
    terms.value(
      quantity({
        scale: 'some_scale',
        lower: { asPrinted: '', value: '1.2' },
      }),
    ),
    '≥ 1.2 (some scale)',
  )
})
