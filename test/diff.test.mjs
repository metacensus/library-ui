// The word diff, run against the built package. `node --test --test-update-snapshots`
// rewrites test/expected/diff.json; read its diff before committing it.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import process from 'node:process'
import { test } from 'node:test'
import {
  diffWords,
  edits,
  tokens,
} from '../packages/library-ui/dist/review/diff.js'

/** The text of the parts that are `kind` and hold more than space. */
const marked = (parts, kind) =>
  parts
    .filter((part) => part.kind === kind && part.text.trim())
    .map((part) => part.text.trim())

const GOLDEN = {
  'an addition before a full stop': ['counts.', 'counts by starting dose.'],
  'spacing alone': ['a  b\nc', 'a b c'],
  'one word between two changes': [
    'The result is consistent with the guideline.',
    'The result is but the cohort was not randomised.',
  ],
  'two words between two changes': ['red big fat dog', 'blue big fat cat'],
  'a removal at the start': ['Not reviewed, final.', 'Final.'],
  'Japanese, a word changed': [
    '調査票の回答を確認しました。',
    '調査票の回答を修正しました。',
  ],
  'nothing changed': ['Same.', 'Same.'],
  'empty before': ['', 'New text.'],
  'empty after': ['Old text.', ''],
}

test('the golden table is the golden fixture', (t) => {
  const golden = Object.fromEntries(
    Object.entries(GOLDEN).map(([name, [a, b]]) => [name, diffWords(a, b)]),
  )
  t.assert.fileSnapshot(
    `${JSON.stringify(golden, null, 2)}\n`,
    join(import.meta.dirname, 'expected/diff.json'),
    { serializers: [(value) => value] },
  )
})

test('an addition before a full stop marks only what was added', () => {
  const parts = diffWords(...GOLDEN['an addition before a full stop'])
  assert.deepEqual(marked(parts, 'added'), ['by starting dose'])
  assert.deepEqual(marked(parts, 'removed'), [])
})

test('a difference in spacing alone marks nothing', () => {
  const parts = diffWords(...GOLDEN['spacing alone'])
  assert.deepEqual([...marked(parts, 'removed'), ...marked(parts, 'added')], [])
})

test('one word of common ground between two changes joins them', () => {
  const parts = diffWords(...GOLDEN['one word between two changes'])
  assert.deepEqual(marked(parts, 'removed'), ['consistent with the guideline'])
  assert.deepEqual(marked(parts, 'added'), [
    'but the cohort was not randomised',
  ])
  const kept = diffWords(...GOLDEN['two words between two changes'])
  assert.deepEqual(marked(kept, 'removed'), ['red', 'dog'])
})

test('Japanese splits into words', () => {
  assert.deepEqual(tokens('調査票の回答'), ['調査', '票', 'の', '回答'])
  const parts = diffWords(...GOLDEN['Japanese, a word changed'])
  assert.deepEqual(marked(parts, 'removed'), ['確認'])
  assert.deepEqual(marked(parts, 'added'), ['修正'])
})

/** A seeded generator, so a failing pair is the same on every run. */
const random = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** The fewest edits from `a` to `b`: those outside a longest common
 *  subsequence. */
const reference = (a, b) => {
  let row = new Array(b.length + 1).fill(0)
  for (const x of a) {
    const next = [0]
    for (let j = 0; j < b.length; j++) {
      next.push(x === b[j] ? row[j] + 1 : Math.max(row[j + 1], next[j]))
    }
    row = next
  }
  return a.length + b.length - 2 * row[b.length]
}

test('over 500 seeded pairs the edits are fewest, and the parts rebuild both texts', () => {
  const next = random(230)
  const VOCABULARY = ['dose', 'the', 'counts', 'a', ',', '.', 'by', '回答']
  const text = () =>
    Array.from(
      { length: Math.floor(next() * 30) },
      () => VOCABULARY[Math.floor(next() * VOCABULARY.length)],
    ).join(next() < 0.2 ? '  ' : ' ')
  for (let n = 0; n < 500; n++) {
    const [before, after] = [text(), text()]
    const [a, b] = [tokens(before), tokens(after)]
    const script = edits(a, b)
    const changed = script.filter((edit) => edit !== 'same').length
    assert.ok(changed <= reference(a, b), `${before} | ${after}`)
    const parts = diffWords(before, after)
    const rebuilt = (kind) =>
      parts
        .filter((part) => part.kind !== kind)
        .map((part) => part.text)
        .join('')
    assert.equal(rebuilt('added'), before)
    assert.equal(rebuilt('removed'), after)
  }
})

const twenty = (word) => Array.from({ length: 20_000 }, word).join(' ')
const pick = random(186)
const vocabulary = () => twenty(() => `w${Math.floor(pick() * 50)}`)
const [shared, also] = [vocabulary(), vocabulary()]

test('two texts from one vocabulary pass the bound inside the edit script, not before it', () => {
  assert.deepEqual(new Set(tokens(shared)), new Set(tokens(also)))
  assert.equal(edits(tokens(shared), tokens(also)), undefined)
})

/** `words` and a tally of the tokens read from it, so a test can see how much
 *  the diff compared without a clock. */
const counted = (words) => {
  const tally = { reads: 0 }
  const proxy = new Proxy(words, {
    get(target, key, receiver) {
      if (typeof key === 'string' && /^\d+$/.test(key)) tally.reads++
      return Reflect.get(target, key, receiver)
    },
  })
  return [proxy, tally]
}

const LIMIT = 1000
const none = [twenty((_, i) => `alpha${i}`), twenty((_, i) => `beta${i}`)]
// Myers runs d = 0..LIMIT and visits d + 1 diagonals on pass d, about
// LIMIT² / 2 visits, each reading a token of each text. The bound allows twice
// that for the runs of matches that extend a visit. It does not grow with the
// length of the texts, which is the point: a full grid would read 40,000² tokens.
const BOUND = 2 * (LIMIT + 1) ** 2
// A diff that copies or interns its inputs reads none of the proxies at all.
const FLOOR = LIMIT ** 2 / 2

// The pre-check reads every token of both texts once for each direction. The
// edit script's own pass reads about a million, six times as many.
const PRECHECK = 2 * (tokens(none[0]).length + tokens(none[1]).length)

for (const [name, before, after, floor, bound] of [
  [
    'with no word in common',
    ...none,
    // The count of unshared tokens refuses it before the edit script starts.
    PRECHECK,
    PRECHECK,
  ],
  ['drawn from one 50-word vocabulary', shared, also, FLOOR, BOUND],
]) {
  test(`two 20,000-word texts ${name} are each whole, within the work bound`, () => {
    assert.deepEqual(diffWords(before, after), [
      { kind: 'removed', text: before },
      { kind: 'added', text: after },
    ])
    const [a, x] = counted(tokens(before))
    const [b, y] = counted(tokens(after))
    assert.equal(edits(a, b), undefined)
    const reads = x.reads + y.reads
    assert.ok(reads <= bound, `${reads} reads, past ${bound}`)
    assert.ok(reads >= floor, `${reads} reads, short of ${floor}`)
  })
}

test('the LIMIT of 1,000 changed tokens is the edge of the edit script', () => {
  // Every token is shared, so the count of unshared tokens passes and only the
  // edit script's own cap can refuse. Swapping a neighbouring pair is two edits.
  const base = Array.from({ length: 3000 }, (_, i) => `w${i}`)
  const swapped = (pairs) =>
    base.map((_, i) => (i >= 2 * pairs ? base[i] : base[i % 2 ? i - 1 : i + 1]))
  const changed = (script) => script.filter((edit) => edit !== 'same').length
  assert.equal(changed(edits(base, swapped(500))), 1000)
  assert.equal(edits(base, swapped(501)), undefined)
  // One token fewer is a 1,001st edit, still past it.
  assert.equal(edits(base, swapped(500).slice(0, -1)), undefined)
  assert.equal(changed(edits(base, swapped(499).slice(0, -1))), 999)
})

// A wall-clock check measures the host, so it runs only on request:
// `PERF=1 node --test test/diff.test.mjs`.
test(
  'two 20,000-word texts from one 50-word vocabulary diff in under 100 ms',
  { skip: process.env.PERF !== '1' },
  () => {
    const took = Math.min(
      ...[1, 2, 3].map(() => {
        const start = performance.now()
        diffWords(shared, also)
        return performance.now() - start
      }),
    )
    assert.ok(took < 100, `${took} ms`)
  },
)
