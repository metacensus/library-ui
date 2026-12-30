// How an escalations page reads a listing of Operants, against the built package.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  delegatorOf,
  escalations,
  escalationSortKey,
  operantIndex,
  pathTo,
  pollState,
  subOf,
  visibleText,
  waitsForPerson,
} from '@metacensus/library-ui'

const escalation = { kind: 'Escalation', from: 'x', text: 'help' }
const sub = (id, escalated) => ({ id, name: 'Worker', escalated })
const operant = (id, over = {}) => ({
  id,
  name: 'Worker',
  execution: 'Running',
  startedAt: '2026-12-21T00:00:00Z',
  parentId: '',
  status: { delegator: '', subs: [] },
  ...over,
})
const status = (delegator, extra = {}) => ({ delegator, subs: [], ...extra })
const waits = (listed, id) =>
  waitsForPerson(
    listed.find((o) => o.id === id),
    operantIndex(listed),
  )

test('a root holding an escalation waits for a person', () => {
  const root = operant('root-1', { status: status('', { escalation }) })
  assert.equal(waitsForPerson(root, operantIndex([root])), true)
})

test('an Operant with no escalation does not wait', () => {
  const root = operant('root-1')
  assert.equal(waitsForPerson(root, operantIndex([root])), false)
})

test('a plain-workflow delegator drops the escalation, so a person answers', () => {
  const listed = [
    operant('flow-1', { status: undefined }),
    operant('flow-1/Worker-1', {
      parentId: 'flow-1',
      status: status('flow-1', { escalation }),
    }),
  ]
  assert.equal(delegatorOf(listed[1], operantIndex(listed)).kind, 'workflow')
  assert.equal(waits(listed, 'flow-1/Worker-1'), true)
})

test('an Agent delegator holding the sub escalated answers it', () => {
  const listed = [
    operant('root-1', {
      status: status('', { subs: [sub('root-1/Worker-1', true)] }),
    }),
    operant('root-1/Worker-1', {
      parentId: 'root-1',
      status: status('root-1', { escalation }),
    }),
  ]
  const index = operantIndex(listed)
  assert.equal(delegatorOf(listed[1], index).kind, 'operant')
  assert.equal(subOf(listed[1], index).escalated, true)
  assert.equal(waits(listed, 'root-1/Worker-1'), false)
})

test('an Agent delegator that has not yet marked the sub leaves it to a person', () => {
  const listed = [
    operant('root-1', {
      status: status('', { subs: [sub('root-1/Worker-1', false)] }),
    }),
    operant('root-1/Worker-1', {
      parentId: 'root-1',
      status: status('root-1', { escalation }),
    }),
  ]
  assert.equal(waits(listed, 'root-1/Worker-1'), true)
})

test('an ended delegator takes nothing, so a person answers', () => {
  const listed = [
    operant('root-1', {
      execution: 'Completed',
      status: status('', { subs: [sub('root-1/Worker-1', true)] }),
    }),
    operant('root-1/Worker-1', {
      parentId: 'root-1',
      status: status('root-1', { escalation }),
    }),
  ]
  assert.equal(delegatorOf(listed[1], operantIndex(listed)).kind, 'ended')
  assert.equal(waits(listed, 'root-1/Worker-1'), true)
})

test('a delegator not yet listed leaves the escalation to a person', () => {
  const listed = [
    operant('root-1/Worker-1', {
      parentId: 'root-1',
      status: status('root-1', { escalation }),
    }),
  ]
  assert.deepEqual(delegatorOf(listed[0], operantIndex(listed)), {
    kind: 'unlisted',
    id: 'root-1',
  })
  assert.equal(waits(listed, 'root-1/Worker-1'), true)
})

test('a delegator that has not answered a query is not an Agent', () => {
  const listed = [
    operant('root-1', { status: undefined }),
    operant('root-1/Worker-1', {
      parentId: 'root-1',
      status: status('root-1', { escalation }),
    }),
  ]
  assert.equal(waits(listed, 'root-1/Worker-1'), true)
})

test('an Operant with no status has no delegator to read', () => {
  const op = operant('root-1', { status: undefined })
  assert.deepEqual(delegatorOf(op, operantIndex([op])), { kind: 'unread' })
  assert.equal(subOf(op, operantIndex([op])), undefined)
})

test('a completed one-shot holding an escalation waits for no one', () => {
  const done = operant('root-1', {
    execution: 'Completed',
    status: status('', { escalation }),
  })
  assert.equal(waitsForPerson(done, operantIndex([done])), false)
  const split = escalations([done])
  assert.deepEqual(split, { forPerson: [], heldByAgent: [] })
})

test('escalations splits by who answers and orders by run start, oldest first', () => {
  const listed = [
    operant('root-1', {
      startedAt: '2026-12-21T03:00:00Z',
      status: status('', { subs: [sub('root-1/Worker-1', true)] }),
    }),
    operant('root-1/Worker-1', {
      parentId: 'root-1',
      startedAt: '2026-12-21T01:00:00Z',
      status: status('root-1', { escalation }),
    }),
    operant('root-2', {
      startedAt: '2026-12-21T02:00:00Z',
      status: status('', { escalation }),
    }),
    operant('root-3', {
      startedAt: '2026-12-21T00:30:00Z',
      status: status('', { escalation }),
    }),
  ]
  const { forPerson, heldByAgent } = escalations(listed)
  assert.deepEqual(
    forPerson.map((o) => o.id),
    ['root-3', 'root-2'],
  )
  assert.deepEqual(
    heldByAgent.map((o) => o.id),
    ['root-1/Worker-1'],
  )
  assert.equal(escalationSortKey(listed[0]), '2026-12-21T03:00:00Z')
})

test('no rule reads an Operant by its name or the form of its id', () => {
  const listed = [
    operant('a', { name: 'Coordinator', status: status('', { escalation }) }),
    operant('b/c-d', { name: 'Other', status: status('', { escalation }) }),
  ]
  assert.deepEqual(
    escalations(listed).forPerson.map((o) => o.id),
    ['a', 'b/c-d'],
  )
})

test('pathTo runs from the root to the Operant', () => {
  const listed = [
    operant('root-1'),
    operant('root-1/Worker-1', { parentId: 'root-1' }),
    operant('root-1/Worker-1/Aide-1', { parentId: 'root-1/Worker-1' }),
  ]
  assert.deepEqual(
    pathTo(operantIndex(listed), 'root-1/Worker-1/Aide-1').map((o) => o.id),
    ['root-1', 'root-1/Worker-1', 'root-1/Worker-1/Aide-1'],
  )
})

test('pathTo stops at a parent the listing lacks, and is empty for an unlisted id', () => {
  const listed = [
    operant('root-1/Worker-1', { parentId: 'root-1' }),
    operant('root-1/Worker-1/Aide-1', { parentId: 'root-1/Worker-1' }),
  ]
  const index = operantIndex(listed)
  assert.deepEqual(
    pathTo(index, 'root-1/Worker-1/Aide-1').map((o) => o.id),
    ['root-1/Worker-1', 'root-1/Worker-1/Aide-1'],
  )
  assert.deepEqual(pathTo(index, 'missing'), [])
})

test('pathTo stops at a cycle', () => {
  const listed = [
    operant('a', { parentId: 'c' }),
    operant('b', { parentId: 'a' }),
    operant('c', { parentId: 'b' }),
    operant('self', { parentId: 'self' }),
  ]
  const index = operantIndex(listed)
  assert.deepEqual(
    pathTo(index, 'c').map((o) => o.id),
    ['a', 'b', 'c'],
  )
  assert.deepEqual(
    pathTo(index, 'self').map((o) => o.id),
    ['self'],
  )
})

test('pollState reads no poll, fresh and stale', () => {
  const ok = { fetchedAt: '2026-12-24T18:00:00Z', failedAt: '', error: '' }
  assert.equal(pollState(undefined), 'none')
  assert.equal(pollState({ fetchedAt: '', failedAt: '', error: '' }), 'none')
  assert.equal(pollState(ok), 'fresh')
  assert.equal(
    pollState({ ...ok, failedAt: '2026-12-24T18:00:15Z', error: 'down' }),
    'stale',
  )
})

test('visibleText shows bidi and control characters and leaves the rest', () => {
  assert.equal(visibleText('file\u202Etxt'), 'file\\u{202E}txt')
  assert.equal(
    visibleText('\u2066x\u2069\u200E\u200F\u061C'),
    '\\u{2066}x\\u{2069}\\u{200E}\\u{200F}\\u{061C}',
  )
  assert.equal(
    visibleText('a\u0007b\u0000\u007F\u0085'),
    'a\\u{0007}b\\u{0000}\\u{007F}\\u{0085}',
  )
  assert.equal(visibleText('a\r'), 'a\\u{000D}')
  assert.equal(
    visibleText('plain words\n\tüñí 日本'),
    'plain words\n\tüñí 日本',
  )
})
