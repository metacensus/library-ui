// The footer lockup's sequence, run against the built package.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  MORPH_MS,
  RESOLVE_AT,
  RESOLVE_MS,
  RUN_MS,
  WORDMARK_AT,
  WORDS_OUT_AT,
  derive,
} from '../packages/library-ui/dist/glyphs/evidenceConsensusSteps.js'

const grid = (from, to, step = 10) => {
  const out = []
  for (let t = from; t <= to; t += step) out.push(t)
  return out
}

test('the sequence starts as the mark alone, with no sentence and no logo', () => {
  // The first frame is also the frame anything that never gets a clock is
  // left on, so it has to be a coherent picture rather than a blank.
  assert.deepEqual(derive(0), {
    mark: 0,
    evidence: 0,
    consensus: 0,
    logo: 0,
    slide: 0,
  })
})

test('the whole statement stands when the morph ends', () => {
  const f = derive(MORPH_MS)
  assert.equal(f.mark, 1)
  assert.equal(f.evidence, 1)
  assert.equal(f.consensus, 1)
  assert.equal(f.logo, 0)
})

test('the statement holds completely still before it is taken away', () => {
  // The pause is the point: a sentence that starts dissolving as it lands
  // was never readable.
  const held = derive(MORPH_MS)
  for (const t of grid(MORPH_MS, WORDS_OUT_AT)) {
    assert.deepEqual(derive(t), held, `at ${t}ms`)
  }
  // The arrow is untouched while the words are leaving.
  for (const t of grid(WORDS_OUT_AT, RESOLVE_AT)) {
    assert.equal(derive(t).mark, 1, `at ${t}ms`)
    assert.equal(derive(t).logo, 0, `at ${t}ms`)
  }
})

test('both words clear before any of the resolve begins', () => {
  const f = derive(RESOLVE_AT)
  assert.equal(f.evidence, 0)
  assert.equal(f.consensus, 0)
  // Still the arrow, still at the head of nothing: nothing has moved yet.
  assert.equal(f.mark, 1)
  assert.equal(f.logo, 0)
  assert.equal(f.slide, 0)
})

test('the reversal and the slide run as one move', () => {
  // The arrow unwinding and the travel are the same event, so they share a window.
  for (const t of grid(RESOLVE_AT, RESOLVE_AT + RESOLVE_MS)) {
    const f = derive(t)
    assert.ok(Math.abs(f.mark - (1 - f.slide)) < 1e-10, `at ${t}ms`)
  }
})

test('the wordmark is held back a beat, then settles last', () => {
  // The name arrives to a mark already on its way, not racing it.
  assert.equal(derive(RESOLVE_AT).logo, 0)
  for (const t of grid(RESOLVE_AT, WORDMARK_AT)) {
    assert.equal(derive(t).logo, 0, `at ${t}ms`)
  }
  // By the time it starts, the mark is all but home.
  assert.ok(derive(WORDMARK_AT).slide > 0.9)
  assert.ok(derive(WORDMARK_AT + 1).logo > 0)
  // And the mark lands before the name finishes.
  assert.equal(derive(RESOLVE_AT + RESOLVE_MS).slide, 1)
  assert.ok(derive(RESOLVE_AT + RESOLVE_MS).logo < 1)
})

test('the sequence ends on the logo: the mark and the wordmark, slid home', () => {
  assert.deepEqual(derive(RUN_MS), {
    mark: 0,
    evidence: 0,
    consensus: 0,
    logo: 1,
    slide: 1,
  })
})

test('the wordmark and the slide only move forward', () => {
  for (const key of ['logo', 'slide']) {
    let previous = -1
    for (const t of grid(RESOLVE_AT, RUN_MS, 5)) {
      const value = derive(t)[key]
      assert.ok(value >= previous, `${key} at ${t}ms`)
      previous = value
    }
  }
})

test('the sequence clamps outside the run rather than extrapolating', () => {
  assert.deepEqual(derive(-500), derive(0))
  assert.deepEqual(derive(RUN_MS + 5000), derive(RUN_MS))
})

test('every value stays within 0 to 1 and finite', () => {
  for (const t of grid(-200, RUN_MS + 200, 7)) {
    for (const [key, value] of Object.entries(derive(t))) {
      assert.ok(Number.isFinite(value), `${key} at ${t}ms`)
      assert.ok(value >= 0 && value <= 1, `${key} at ${t}ms`)
    }
  }
})
