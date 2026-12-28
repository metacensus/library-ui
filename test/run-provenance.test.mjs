// The revision that last changed a part or a step param, and the agent's reason.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  partChangedIn,
  reasonOf,
  stepParamChangedIn,
} from '@metacensus/library-ui'

const rev = (revision, fromProposal, changes, plan) => ({
  revision,
  fromProposal,
  changes: changes.map(([part, key]) => ({ part, key })),
  plan: plan.map(([id, ...params]) => ({
    step: id,
    params: params.map(([name, value]) => ({ name, value })),
  })),
})
const s2 = (...params) => ['s2', ['effect_sizes', 's1'], ...params]

const revisions = [
  rev(4, 0, [['Step', 's2']], [s2(['method', 'fixed_effect'])]),
  rev(
    5,
    10,
    [
      ['Outcome', ''],
      ['Filter', 'design'],
      ['Step', 's2'],
    ],
    [s2(['method', 'random_effects'])],
  ),
  rev(
    6,
    0,
    [['Step', 's2']],
    [s2(['method', 'random_effects'], ['tau_squared', 'dersimonian_laird'])],
  ),
]
const messages = [
  {
    seq: 10,
    proposal: {
      reasons: [
        {
          part: 'Filter',
          key: 'design',
          param: '',
          why: 'Only randomized designs.',
        },
        { part: 'Step', key: 's2', param: 'method', why: 'Settings differ.' },
        { part: 'Step', key: 's2', param: 'tau_squared', why: 'Asked for.' },
        { part: 'Measure', key: '', param: '', why: 'Left unread.' },
      ],
    },
  },
]

test('a part reads the latest revision whose changes name it', () => {
  assert.equal(partChangedIn(revisions, 'Filter', 'design')?.revision, 5)
  assert.equal(partChangedIn(revisions, 'Step', 's2')?.revision, 6)
  assert.equal(partChangedIn(revisions, 'Tally'), undefined)
})

test('a later member edit of one param clears only that param', () => {
  assert.equal(stepParamChangedIn(revisions, 's2', 'method')?.revision, 5)
  assert.equal(stepParamChangedIn(revisions, 's2', 'tau_squared')?.revision, 6)
  assert.equal(stepParamChangedIn(revisions, 's2', 'effect_sizes')?.revision, 4)
  assert.equal(stepParamChangedIn(revisions, 's2', 'nope'), undefined)
  assert.equal(stepParamChangedIn(revisions, 's9', 'method'), undefined)
})

test('the walks do not depend on the order revisions are given', () => {
  const shuffled = [revisions[2], revisions[0], revisions[1]]
  assert.equal(stepParamChangedIn(shuffled, 's2', 'method')?.revision, 5)
  assert.equal(partChangedIn(shuffled, 'Step', 's2')?.revision, 6)
})

test('reasonOf finds the proposal reason for a part, a filter key and a step param', () => {
  assert.equal(
    reasonOf(revisions, messages, 'Filter', 'design'),
    'Only randomized designs.',
  )
  assert.equal(
    reasonOf(revisions, messages, 'Step', 's2', 'method'),
    'Settings differ.',
  )
})

test('reasonOf finds none for a member revision or a reason left out', () => {
  // revision 6 is a member's: tau_squared has no reason though message 10 holds one
  assert.equal(
    reasonOf(revisions, messages, 'Step', 's2', 'tau_squared'),
    undefined,
  )
  // revision 5 changed Outcome, and the proposal gave no reason for it
  assert.equal(reasonOf(revisions, messages, 'Outcome'), undefined)
  // a message that is not held
  assert.equal(reasonOf(revisions, [], 'Filter', 'design'), undefined)
  // a part no revision changed
  assert.equal(reasonOf(revisions, messages, 'Measure'), undefined)
})
