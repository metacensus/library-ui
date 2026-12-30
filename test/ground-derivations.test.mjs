// The derivations pages share, run against the built package.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  counted,
  fieldDisplayNames,
  latestRecorded,
  latestSealed,
  longDate,
  plural,
  shortDate,
} from '@metacensus/library-ui'

test('plural is the singular for exactly 1 and the plural for any other number', () => {
  assert.equal(plural(1, 'study', 'studies'), 'study')
  for (const n of [0, 2, -1, 1.5])
    assert.equal(plural(n, 'study', 'studies'), 'studies', String(n))
})

test('counted is the number and its word, the plural an s on the singular unless given', () => {
  assert.equal(counted(1, 'paper'), '1 paper')
  assert.equal(counted(0, 'paper'), '0 papers')
  assert.equal(counted(3, 'paper'), '3 papers')
  assert.equal(counted(1, 'study', 'studies'), '1 study')
  assert.equal(counted(4, 'study', 'studies'), '4 studies')
})

test('counts group their digits by thousands', () => {
  assert.equal(counted(12408, 'paper'), '12,408 papers')
  assert.equal(counted(1111, 'paper'), '1,111 papers')
  assert.equal(counted(999, 'paper'), '999 papers')
})

test('the dates read in UTC, with the year only in the long form', () => {
  const late = new Date('2025-12-31T23:30:00Z')
  assert.equal(shortDate(late), '31 Dec')
  assert.equal(longDate(late), '31 Dec 2025')
  const early = new Date('2026-01-01T00:30:00Z')
  assert.equal(shortDate(early), '1 Jan')
  assert.equal(longDate(early), '1 Jan 2026')
})

test('latestRecorded is the record most recently recorded, the first listed of a tie', () => {
  const at = (id, recorded) => ({ id, recorded, extra: id })
  const old = at('old', '2026-01-01T00:00:00Z')
  const mid = at('mid', '2026-02-01T00:00:00Z')
  const tie = at('tie', '2026-02-01T00:00:00Z')
  const newest = at('new', '2026-03-01T00:00:00Z')
  assert.equal(latestRecorded([]), null)
  assert.equal(latestRecorded([old, newest, mid]), newest)
  assert.equal(latestRecorded([newest, mid, old]), newest)
  assert.equal(latestRecorded([mid, tie]), mid)
  assert.equal(latestRecorded([tie, mid]), tie)
})

test('a record with no readable time ranks last, wherever it is listed', () => {
  const dated = { id: 'dated', recorded: '2026-01-01T00:00:00Z' }
  for (const blank of [
    { id: 'none' },
    { id: 'empty', recorded: '' },
    { id: 'bad', recorded: 'soon' },
  ]) {
    assert.equal(latestRecorded([blank, dated]), dated, blank.id)
    assert.equal(latestRecorded([dated, blank]), dated, blank.id)
  }
  const first = { id: 'a' }
  assert.equal(latestRecorded([first, { id: 'b', recorded: 'x' }]), first)
})

test('latestSealed is the newest recorded of the sealed records, else null', () => {
  const run = (id, recorded, seal) => ({ id, recorded, seal })
  const open = run('open', '2026-03-01T00:00:00Z')
  const old = run('old', '2026-01-01T00:00:00Z', {})
  const mid = run('mid', '2026-02-01T00:00:00Z', {})
  const tie = run('tie', '2026-02-01T00:00:00Z', {})
  const unset = run('unset', '2026-04-01T00:00:00Z', undefined)
  const none = run('none', '2026-04-01T00:00:00Z', null)
  assert.equal(latestSealed([open, unset, none]), null)
  assert.equal(latestSealed([old, open, mid]), mid)
  assert.equal(latestSealed([mid, tie]), mid)
  assert.equal(latestSealed([tie, mid]), tie)
})

test("fieldDisplayNames drops its own table's leading name where something remains", () => {
  assert.deepEqual(
    fieldDisplayNames('sample', [
      'sample.weight',
      'sample.a.b',
      'sample.sample.x',
      'height',
    ]),
    ['weight', 'a.b', 'sample.x', 'height'],
  )
})

test('fieldDisplayNames leaves a name unchanged when nothing would remain or another table leads it', () => {
  assert.deepEqual(
    fieldDisplayNames('sample', [
      'sample.',
      'sample',
      'other.weight',
      'samples.weight',
      'weight',
    ]),
    ['sample.', 'sample', 'other.weight', 'samples.weight', 'weight'],
  )
})

test('fieldDisplayNames keeps whole names where two fields of a table would read alike', () => {
  assert.deepEqual(
    fieldDisplayNames('sample', ['sample.weight', 'weight', 'sample.height']),
    ['sample.weight', 'weight', 'height'],
  )
  assert.deepEqual(fieldDisplayNames('sample', ['sample.a.b', 'a.b']), [
    'sample.a.b',
    'a.b',
  ])
})

test("fieldDisplayNames keeps a whole name where its stripped name is another field's whole name", () => {
  assert.deepEqual(
    fieldDisplayNames('sample', ['sample.sample.x', 'sample.x']),
    ['sample.sample.x', 'x'],
  )
})

test('fieldDisplayNames derives each table on its own where two tables share a name', () => {
  assert.deepEqual(
    fieldDisplayNames('sample', ['sample.weight', 'arm.weight']),
    ['weight', 'arm.weight'],
  )
  assert.deepEqual(fieldDisplayNames('arm', ['arm.weight', 'sample.weight']), [
    'weight',
    'sample.weight',
  ])
  assert.deepEqual(fieldDisplayNames('arm', ['weight']), ['weight'])
})
