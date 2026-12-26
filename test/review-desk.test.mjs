// Review desk's fake server: its records, the rules that tie them together,
// the papers it loads, and the app's boundary.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, sep } from 'node:path'
import { test } from 'node:test'
import { QueryClient } from '@tanstack/react-query'
import ts from 'typescript'
import { key, writeOptions } from '../sampler/src/review-desk/server/cache.ts'
import { fileOf } from '../sampler/src/review-desk/server/files.ts'
import {
  advance,
  comment,
  extract,
  Held,
  closed,
  eligibleVoters,
  fieldsRead,
  invite,
  keptRead,
  nextPaper,
  nextStep,
  nextSteps,
  openThread,
  openDisagreements,
  openThreads,
  protocolFields,
  publish,
  resolveDisagreement,
  resolveThread,
  reviseProtocol,
  setNotify,
  signOff,
  stageOf,
  tally,
  vote,
} from '../sampler/src/review-desk/server/rules.ts'
import { known } from '../sampler/src/review-desk/server/model.ts'
import { generate } from '../sampler/src/review-desk/server/seed.ts'
import {
  createStore,
  RECORDS,
} from '../sampler/src/review-desk/server/store.ts'

const root = join(import.meta.dirname, '..')
const desk = join(root, 'sampler/src/review-desk')
const inDesk = (path) => path === desk || path.startsWith(desk + sep)
const stamp = { by: 'pe-1', at: '2026-12-07T09:00:00.000Z' }
const without = (record, key) =>
  Object.fromEntries(Object.entries(record).filter(([k]) => k !== key))
const inStage = (db, stage) => db.topics.find((t) => stageOf(t) === stage)

test('the records are the same on every call, and every reference resolves', () => {
  const db = generate()
  assert.deepEqual(generate(), db)
  const ids = (key) => new Set(db[key].map((r) => r.id))
  const stamps = (records) =>
    records.flatMap((r) => [r.by, r.resolved?.by].filter(Boolean))
  // Each kind of record, and every id the others use to name one.
  const named = {
    people: [
      db.me,
      ...db.topics.flatMap((t) => [t.lead, ...stamps(t.stages)]),
      ...stamps(db.votes),
      ...stamps(db.threads),
      ...stamps(db.threads.flatMap((t) => t.comments)),
      ...stamps(db.extractions),
      ...stamps(db.disagreements),
      ...stamps(db.protocols),
    ],
    topics: [db.votes, db.threads, db.papers, db.protocols].flatMap((rs) =>
      rs.map((r) => r.topic),
    ),
    papers: [db.extractions, db.disagreements].flatMap((rs) =>
      rs.map((r) => r.paper),
    ),
    extractions: db.disagreements.flatMap((d) => d.extractions),
  }
  for (const [kind, used] of Object.entries(named)) {
    const known = ids(kind)
    assert.deepEqual(
      used.filter((id) => !known.has(id)),
      [],
      kind,
    )
  }
  const subjects = {
    paper: ids('papers'),
    extraction: ids('extractions'),
    protocol: ids('protocols'),
  }
  for (const thread of db.threads.filter((t) => t.subject)) {
    assert.ok(subjects[thread.subject.kind].has(thread.subject.id), thread.id)
  }
  for (const d of db.disagreements) {
    const [a, b] = d.extractions.map((id) =>
      db.extractions.find((x) => x.id === id),
    )
    assert.equal(a.paper, d.paper)
    assert.equal(b.field, a.field)
    assert.notEqual(a.value, b.value, d.id)
  }
})

test('each stage has a topic, and no topic is past what holds it', () => {
  const db = generate()
  for (const stage of [
    'scoping',
    'extracting',
    'voting',
    'signed-off',
    'published',
  ]) {
    assert.ok(inStage(db, stage), stage)
  }
  for (const topic of db.topics) {
    const stage = stageOf(topic)
    if (['signed-off', 'published'].includes(stage)) {
      assert.deepEqual(openThreads(db, topic.id), [], topic.id)
    }
    if (stage === 'published') {
      assert.deepEqual(openDisagreements(db, topic.id), [], topic.id)
    }
  }
})

test('a vote moves its tally, and a second vote by one person replaces the first', () => {
  const db = generate()
  const { id } = inStage(db, 'voting')
  const before = tally(db, id)
  const once = vote(db, { ...stamp, topic: id, choice: 'against' })
  assert.deepEqual(tally(once, id), { ...before, against: before.against + 1 })
  const twice = vote(once, { ...stamp, topic: id, choice: 'for' })
  assert.deepEqual(tally(twice, id), { ...before, for: before.for + 1 })
  assert.throws(
    () =>
      vote(db, { ...stamp, topic: inStage(db, 'scoping').id, choice: 'for' }),
    Held,
  )
})

test('an open thread holds sign-off until it is resolved', () => {
  const db = generate()
  const { id } = inStage(db, 'voting')
  const open = openThreads(db, id)
  assert.notEqual(open.length, 0)
  assert.throws(
    () => signOff(db, id, stamp),
    (error) => error instanceof Held && error.by.length === open.length,
  )
  const resolved = open.reduce((d, t) => resolveThread(d, t.id, stamp), db)
  const signed = signOff(resolved, id, stamp)
  assert.equal(stageOf(signed.topics.find((t) => t.id === id)), 'signed-off')
})

test('an unresolved disagreement holds publishing until it is resolved', () => {
  const db = generate()
  const { id } = inStage(db, 'signed-off')
  const open = openDisagreements(db, id)
  assert.notEqual(open.length, 0)
  assert.throws(
    () => publish(db, id, stamp),
    (error) => error instanceof Held && error.by.length === open.length,
  )
  const settled = open.reduce(
    (d, x) => resolveDisagreement(d, x.id, { ...stamp, value: '1' }),
    db,
  )
  const published = publish(settled, id, stamp)
  assert.equal(stageOf(published.topics.find((t) => t.id === id)), 'published')
  assert.throws(() => publish(db, inStage(db, 'voting').id, stamp), Held)
})

test('a step on a record no id names throws, and sign-off and publishing hold off a topic in another stage', () => {
  const db = generate()
  assert.throws(() => resolveThread(db, 'no-such-thread', stamp), /no-such/)
  assert.throws(
    () => resolveDisagreement(db, 'no-such', { ...stamp, value: '1' }),
    /no-such/,
  )
  for (const stage of ['scoping', 'extracting', 'published']) {
    const { id } = inStage(db, stage)
    assert.throws(() => signOff(db, id, stamp), Held, stage)
  }
})

test('a comment joins an open thread, and a resolved thread takes none', () => {
  const db = generate()
  const [open] = openThreads(db, inStage(db, 'voting').id)
  const said = comment(db, open.id, { ...stamp, body: 'Agreed.' })
  const thread = said.threads.find((t) => t.id === open.id)
  assert.deepEqual(thread.comments.at(-1), {
    ...stamp,
    body: 'Agreed.',
    id: String(open.comments.length + 1),
  })
  const resolved = db.threads.find((t) => t.resolved)
  assert.throws(() => comment(db, resolved.id, { ...stamp, body: 'x' }), Held)
})

/** The records with no extractions, and a paper of a topic in extracting,
 *  whose reads `read` makes. */
function reading() {
  const db = { ...generate(), extractions: [], disagreements: [] }
  const paper = db.papers.find((p) => p.topic === inStage(db, 'extracting').id)
  const read = (by, value) => ({
    paper: paper.id,
    field: 'participants',
    value,
    by,
    at: stamp.at,
  })
  return { db, paper, read }
}
const valuesOf = (db, disagreement) =>
  disagreement.extractions.map(
    (id) => db.extractions.find((x) => x.id === id).value,
  )

test('two people reading one field differently make a disagreement, once while it is open', () => {
  const { db, read } = reading()
  const agreed = extract(
    extract(db, read('pe-2', '1284')),
    read('pe-3', '1,284 '),
  )
  assert.equal(agreed.disagreements.length, 0, 'one value, written two ways')
  assert.equal(agreed.extractions.length, 2)

  const split = extract(agreed, read('pe-3', '2,184'))
  assert.equal(split.disagreements.length, 1)
  assert.deepEqual(valuesOf(split, split.disagreements[0]), ['1284', '2,184'])
  const again = extract(split, read('pe-2', '999'))
  assert.equal(again.disagreements.length, 1)
  // Closing it stays a person's resolve, not a read that agrees.
  const agreeing = extract(split, read('pe-3', '1284'))
  assert.equal(agreeing.disagreements.length, 1)
  assert.equal(agreeing.disagreements[0].resolved, undefined)
})

test('once a disagreement is resolved, a read is held to the value it settled on', () => {
  const { db, read } = reading()
  const split = extract(extract(db, read('pe-2', '1')), read('pe-3', '2'))
  const [made] = split.disagreements
  const settled = resolveDisagreement(split, made.id, { ...stamp, value: '1' })
  // The same value read again, by either side, opens nothing: the other
  // person's stale read no longer counts.
  for (const by of ['pe-2', 'pe-3']) {
    assert.equal(
      extract(settled, read(by, '1')).disagreements.length,
      1,
      `${by} reads 1 again`,
    )
  }
  const reopened = extract(settled, read('pe-2', '3'))
  assert.equal(reopened.disagreements.length, 2)
  assert.deepEqual(valuesOf(reopened, reopened.disagreements[1]), ['1', '3'])
  // The read kept is the one whose value it settled on, '1' read by pe-2.
  assert.equal(keptRead(settled, settled.disagreements[0]).by, 'pe-2')
})

test('a read on a page past its paper’s file is held', () => {
  const db = generate()
  const topic = inStage(db, 'extracting').id
  const paper = db.papers.find((p) => p.topic === topic && p.pages)
  const on = (page) => () =>
    extract(db, {
      ...stamp,
      paper: paper.id,
      field: 'events',
      value: '1',
      page,
    })
  assert.doesNotThrow(on(paper.pages))
  assert.throws(on(paper.pages + 1), Held)
})

test('extraction is refused outside the extracting stage, and a resolve is refused twice', () => {
  const db = generate()
  const voting = db.papers.find((p) => p.topic === inStage(db, 'voting').id)
  assert.throws(
    () =>
      extract(db, {
        ...stamp,
        paper: voting.id,
        field: 'events',
        value: '1',
      }),
    Held,
  )
  const disagreement = db.disagreements.find((d) => d.resolved)
  assert.throws(
    () => resolveDisagreement(db, disagreement.id, { ...stamp, value: '1' }),
    Held,
  )
  const thread = db.threads.find((t) => t.resolved)
  assert.throws(() => resolveThread(db, thread.id, stamp), Held)
  const [open] = openThreads(db, inStage(db, 'voting').id)
  assert.deepEqual(
    resolveThread(db, open.id, stamp).threads.find((t) => t.id === open.id)
      .resolved,
    stamp,
  )
})

test('every change names a person who is one', () => {
  const db = generate()
  const nobody = { ...stamp, by: 'no-such-person' }
  const voting = inStage(db, 'voting').id
  const [open] = openThreads(db, voting)
  const [split] = openDisagreements(db, inStage(db, 'signed-off').id)
  const { paper } = db.extractions[0]
  for (const step of [
    () => vote(db, { ...nobody, topic: voting, choice: 'for' }),
    () => comment(db, open.id, { ...nobody, body: 'x' }),
    () => openThread(db, { ...nobody, topic: voting, about: 'x', body: 'y' }),
    () => extract(db, { ...nobody, paper, field: 'participants', value: '1' }),
    () =>
      reviseProtocol(db, {
        ...nobody,
        topic: inStage(db, 'scoping').id,
        note: 'x',
        methods: 'y',
        criteria: [],
        fields: ['participants'],
      }),
    () => resolveThread(db, open.id, nobody),
    () => resolveDisagreement(db, split.id, { ...nobody, value: '1' }),
    () => signOff(db, inStage(db, 'voting').id, nobody),
    () => publish(db, inStage(db, 'signed-off').id, nobody),
    () => advance(db, inStage(db, 'scoping').id, nobody, 'scoping'),
  ]) {
    assert.throws(step, /no-such-person/)
  }
})

test('the seeded disagreements are what recording its extractions makes', () => {
  const db = generate()
  const extracting = (t) => ({
    ...t,
    stages: [...t.stages, { ...stamp, stage: 'extracting' }],
  })
  const replayed = db.extractions.reduce(
    // extract numbers each read as the seed does, so the seed's id goes.
    (d, read) => extract(d, without(read, 'id')),
    {
      ...db,
      // Each topic was extracting when its papers were read.
      topics: db.topics.map(extracting),
      extractions: [],
      disagreements: [],
    },
  )
  assert.deepEqual(replayed.extractions, db.extractions)
  assert.deepEqual(
    replayed.disagreements,
    db.disagreements.map((d) => without(d, 'resolved')),
  )
})

test('a thread opens on a topic or a record of it, with its first comment', () => {
  const db = generate()
  const { id: topic } = inStage(db, 'voting')
  const paper = db.papers.find((p) => p.topic === topic)
  const n = db.threads.filter((t) => t.topic === topic).length
  const opened = openThread(db, {
    ...stamp,
    topic,
    about: 'The dose groups',
    subject: { kind: 'paper', id: paper.id },
    body: 'Are the groups comparable?',
  })
  assert.deepEqual(opened.threads.at(-1), {
    id: `${topic}-th-${n + 1}`,
    topic,
    about: 'The dose groups',
    subject: { kind: 'paper', id: paper.id },
    comments: [{ ...stamp, id: '1', body: 'Are the groups comparable?' }],
  })
  assert.equal(
    openThreads(opened, topic).length,
    openThreads(db, topic).length + 1,
  )
  const plain = openThread(db, { ...stamp, topic, about: 'x', body: 'y' })
  assert.equal('subject' in plain.threads.at(-1), false)
  const about =
    (subject, on = topic) =>
    () =>
      openThread(db, { ...stamp, topic: on, about: 'x', subject, body: 'y' })
  for (const kind of ['paper', 'extraction', 'protocol']) {
    assert.throws(about({ kind, id: 'no-such-record' }), Held, kind)
  }
  assert.throws(about(undefined, 'no-such-topic'), /no-such-topic/)
  // A record of another topic is no subject of this one.
  const other = db.topics.find((t) => t.id !== topic).id
  assert.throws(about({ kind: 'paper', id: paper.id }, other), Held)
  const extraction = db.extractions.find((x) => x.paper === paper.id)
  assert.ok(extraction, 'the voting topic’s paper has an extraction to open on')
  const protocol = db.protocols.find((p) => p.topic === topic)
  for (const subject of [
    { kind: 'extraction', id: extraction.id },
    { kind: 'protocol', id: protocol.id },
  ]) {
    assert.doesNotThrow(about(subject), subject.kind)
    assert.throws(about(subject, other), Held, subject.kind)
  }
})

test('a protocol revision becomes its topic’s next version', () => {
  const db = generate()
  const { id: topic } = inStage(db, 'scoping')
  const latest = Math.max(
    ...db.protocols.filter((p) => p.topic === topic).map((p) => p.version),
  )
  const revised = reviseProtocol(db, {
    ...stamp,
    topic,
    note: 'Adds a criterion.',
    methods: 'As before.',
    criteria: ['Randomised'],
    fields: ['odds-ratio'],
  })
  assert.deepEqual(revised.protocols.at(-1), {
    ...stamp,
    topic,
    note: 'Adds a criterion.',
    methods: 'As before.',
    criteria: ['Randomised'],
    fields: ['odds-ratio'],
    id: `${topic}-v${latest + 1}`,
    version: latest + 1,
  })
  const revision = {
    ...stamp,
    topic,
    note: 'x',
    methods: 'y',
    criteria: [],
    fields: ['participants'],
  }
  assert.throws(
    () => reviseProtocol(db, { ...revision, topic: 'no-such-topic' }),
    /no-such-topic/,
  )
  assert.throws(
    () => reviseProtocol(db, { ...revision, fields: [] }),
    Held,
    'no fields',
  )
  for (const stage of ['signed-off', 'published']) {
    assert.throws(
      () => reviseProtocol(db, { ...revision, topic: inStage(db, stage).id }),
      Held,
      stage,
    )
  }
})

test('a topic advances one stage at a time, into sign-off and publishing only as they allow', () => {
  const db = generate()
  const stageAfter = (d, id, from) =>
    stageOf(advance(d, id, stamp, from).topics.find((t) => t.id === id))
  const from = (stage, as = stage) => stageAfter(db, inStage(db, stage).id, as)
  assert.equal(from('scoping'), 'extracting')
  assert.equal(from('extracting'), 'voting')
  for (const stage of ['voting', 'signed-off', 'published']) {
    assert.throws(() => from(stage), Held, stage)
  }
  // A repeated or stale call, from a stage the topic has left, moves nothing.
  const moved = advance(db, inStage(db, 'scoping').id, stamp, 'scoping')
  assert.throws(
    () => advance(moved, inStage(db, 'scoping').id, stamp, 'scoping'),
    Held,
  )
})

test('a topic is closed once signed off or published', () => {
  const db = generate()
  for (const stage of ['scoping', 'extracting', 'voting']) {
    assert.equal(closed(inStage(db, stage)), false, stage)
  }
  for (const stage of ['signed-off', 'published']) {
    assert.equal(closed(inStage(db, stage)), true, stage)
  }
})

test('an invitation adds a person once by their email, and notices are set as chosen', () => {
  const db = generate()
  const person = {
    name: 'Iris Example',
    role: 'Extractor',
    flavor: 'both',
    email: 'iris@example.org',
    bio: 'Invented.',
  }
  const invited = invite(db, person)
  assert.deepEqual(invited.people.at(-1), {
    ...person,
    id: `pe-${db.people.length + 1}`,
    topics: [],
  })
  const [first, second] = db.topics
  const named = invite(db, {
    ...person,
    topics: [first.id, second.id, first.id, 'no-such-topic'],
  })
  assert.deepEqual(named.people.at(-1).topics, [first.id, second.id])
  assert.throws(() => invite(invited, person), Held)
  assert.deepEqual(
    setNotify(db, ['threads', 'threads', 'disagreements']).notify,
    ['threads', 'disagreements'],
  )
})

test('a person’s next steps hold others first: disagreements, threads, votes, reads, then a lead’s go-ahead', () => {
  const db = generate()
  const order = ['settle', 'resolve', 'vote', 'extract', 'advance']
  for (const person of db.people) {
    const steps = nextSteps(db, person.id)
    const kinds = steps.map((s) => order.indexOf(s.kind))
    assert.deepEqual(
      kinds,
      [...kinds].sort((a, b) => a - b),
      person.id,
    )
    assert.ok(steps.every((s) => s.mine))
  }
  const kinds = new Set(nextSteps(db, db.me).map((s) => s.kind))
  for (const kind of ['settle', 'resolve', 'vote', 'advance']) {
    assert.ok(kinds.has(kind), kind)
  }
})

test('a step leaves the list once it is taken', () => {
  const db = generate()
  const votes = (d) =>
    nextSteps(d, db.me)
      .filter((s) => s.kind === 'vote')
      .map((s) => s.topic)
  const [topic] = votes(db)
  const voted = vote(db, { ...stamp, by: db.me, topic, choice: 'for' })
  assert.deepEqual(votes(voted), votes(db).slice(1))

  const settle = nextSteps(db, db.me).find((s) => s.kind === 'settle')
  const settled = openDisagreements(db, settle.topic).reduce(
    (d, x) => resolveDisagreement(d, x.id, { ...stamp, value: '1' }),
    db,
  )
  assert.ok(
    !nextSteps(settled, db.me).some(
      (s) => s.kind === 'settle' && s.topic === settle.topic,
    ),
  )
})

test('an extractor’s step names the papers missing a read of theirs, and a lead extracts nowhere', () => {
  const db = generate()
  const topic = inStage(db, 'extracting')
  const papers = db.papers.filter((p) => p.topic === topic.id)
  const fields = protocolFields(db, topic.id)
  const reader = db.people.find(
    (p) => p.role === 'Extractor' && p.id !== topic.lead,
  )
  // The reader reads every field of every paper but the last.
  let read = {
    ...db,
    extractions: db.extractions.filter((x) => x.by !== reader.id),
  }
  for (const paper of papers.slice(0, -1))
    for (const field of fields)
      read = extract(read, {
        ...stamp,
        by: reader.id,
        paper: paper.id,
        field,
        value: '1',
      })
  const step = nextSteps(read, reader.id).find(
    (s) => s.kind === 'extract' && s.topic === topic.id,
  )
  assert.equal(step.label, 'Extract from 1 paper')
  assert.deepEqual(step.at, { paper: papers.at(-1).id })
  assert.ok(!nextSteps(db, topic.lead).some((s) => s.kind === 'extract'))
})

test('a topic’s next step is the person’s own, else what holds it, else its lead’s go-ahead', () => {
  const db = generate()
  const other = db.people.find((p) => p.role === 'Statistician').id
  const label = (stage) => nextStep(db, inStage(db, stage), other).label
  assert.equal(label('published'), 'Published')
  assert.equal(label('scoping'), 'Start extracting')
  const voting = db.topics.find(
    (t) => stageOf(t) === 'voting' && openThreads(db, t.id).length,
  )
  const held = nextStep(
    vote(db, { ...stamp, by: other, topic: voting.id, choice: 'for' }),
    voting,
    other,
  )
  assert.equal(held.mine, false)
  assert.equal(
    held.label,
    `Held by ${openThreads(db, voting.id).length} thread`,
  )
  assert.deepEqual(
    nextStep(db, voting, voting.lead),
    nextSteps(db, voting.lead).find((s) => s.topic === voting.id),
  )
})

test('those who may vote are the lead, the extractors, anyone the topic names, and anyone who voted, in the people’s order', () => {
  const db = generate()
  const topic = inStage(db, 'extracting')
  const papers = db.papers.filter((p) => p.topic === topic.id).map((p) => p.id)
  const extractors = new Set(
    db.extractions.filter((x) => papers.includes(x.paper)).map((x) => x.by),
  )
  const ids = (people) => people.map((p) => p.id)
  assert.deepEqual(
    ids(eligibleVoters(db, topic.id)),
    db.people
      .filter((p) => p.id === topic.lead || extractors.has(p.id))
      .map((p) => p.id),
  )
  const outsider = db.people.find(
    (p) => p.id !== topic.lead && !extractors.has(p.id),
  )
  const named = {
    ...db,
    people: db.people.map((p) =>
      p === outsider ? { ...p, topics: [topic.id] } : p,
    ),
  }
  assert.ok(ids(eligibleVoters(named, topic.id)).includes(outsider.id))
  const voting = inStage(db, 'voting')
  for (const v of db.votes.filter((v) => v.topic === voting.id))
    assert.ok(ids(eligibleVoters(db, voting.id)).includes(v.by))
  // The tabs count a vote to cast only for one who may vote: the person
  // signed in may on a topic they lead, and on another they need not.
  const mine = db.topics.find(
    (t) => t.lead === db.me && stageOf(t) === 'voting',
  )
  assert.ok(ids(eligibleVoters(db, mine.id)).includes(db.me))
  const theirs = db.topics.find(
    (t) =>
      stageOf(t) === 'voting' && !ids(eligibleVoters(db, t.id)).includes(db.me),
  )
  assert.ok(theirs, 'a voting topic the person signed in may not vote on')
  assert.throws(() => eligibleVoters(db, 't-0'), /No record/)
})

test('the fields read from a paper are the current protocol’s, by anyone or by one reader', () => {
  const db = generate()
  const topic = inStage(db, 'extracting')
  const paper = db.papers.find((p) => p.topic === topic.id)
  const fields = protocolFields(db, topic.id)
  const reader = db.extractions.find((x) => x.paper === paper.id).by
  assert.deepEqual(
    fieldsRead(db, paper.id),
    fields.filter((f) =>
      db.extractions.some((x) => x.paper === paper.id && x.field === f),
    ),
  )
  assert.deepEqual(fieldsRead(db, paper.id, 'pe-1'), [])
  const read = extract(db, {
    ...stamp,
    paper: paper.id,
    field: fields[0],
    value: '7',
  })
  assert.deepEqual(fieldsRead(read, paper.id, 'pe-1'), [fields[0]])
  assert.ok(fieldsRead(db, paper.id, reader).length > 0)
})

test('the next paper is the one after, wrapping round, with a file and a field the person has not read', () => {
  const db = generate()
  const topic = inStage(db, 'extracting')
  const papers = db.papers.filter((p) => p.topic === topic.id)
  const withFile = papers.filter((p) => p.file)
  assert.equal(nextPaper(db, withFile[0].id, 'pe-1')?.id, withFile[1].id)
  assert.equal(nextPaper(db, withFile.at(-1).id, 'pe-1')?.id, withFile[0].id)
  // Every field of every other paper read, none is next.
  const fields = protocolFields(db, topic.id)
  const read = papers
    .slice(1)
    .flatMap((p) => fields.map((field) => ({ p, field })))
    .reduce(
      (records, { p, field }) =>
        extract(records, { ...stamp, paper: p.id, field, value: '1' }),
      db,
    )
  assert.equal(nextPaper(read, papers[0].id, 'pe-1'), undefined)
})

/** A store over a Map, which records each delay it waits. */
function world(generated = generate()) {
  const items = new Map()
  const waited = []
  const store = createStore({
    storage: {
      getItem: (k) => items.get(k) ?? null,
      setItem: (k, v) => items.set(k, v),
    },
    wait: async (ms) => void waited.push(ms),
    generate: () => generated,
  })
  return { store, items, waited }
}

test('the store seeds once under its versioned key, keeps what a write saves, and saves nothing a rule refuses', async () => {
  const { store, items, waited } = world()
  assert.match(RECORDS, /:v\d+$/)
  const topics = await store.read((db) => db.topics.length)
  assert.equal(JSON.parse(items.get(RECORDS)).topics.length, topics)
  const notify = ['disagreements']
  await store.write((db) => setNotify(db, notify))
  assert.deepEqual(await store.read((db) => db.notify), notify)
  const before = items.get(RECORDS)
  await assert.rejects(
    store.write((db) => publish(db, inStage(db, 'voting').id, stamp)),
    Held,
  )
  assert.equal(items.get(RECORDS), before)
  assert.deepEqual(waited, [300, 300, 300, 300])
})

test('the store waits its latency, and fails as many requests as its switch says', async () => {
  const { store, waited } = world()
  store.setSwitches({ latency: 5, failures: 2 })
  await assert.rejects(
    store.read(() => 1),
    /did not answer/,
  )
  await assert.rejects(
    store.write((db) => db),
    /did not answer/,
  )
  assert.equal(await store.read(() => 1), 1)
  assert.deepEqual(store.switches(), { latency: 5, failures: 0 })
  assert.deepEqual(waited, [5, 5, 5])
})

test('the store throws over records or switches that are not JSON', async () => {
  const { store, items } = world()
  items.set(RECORDS, '{"topics":')
  items.set('review-desk:server', 'not json')
  assert.throws(() => store.switches(), SyntaxError)
  items.set('review-desk:server', '{}')
  await assert.rejects(
    store.read((db) => db.topics.length),
    SyntaxError,
  )
})

// Each records key, and the hash of the seed it holds. A change to the seed
// fails here: bump RECORDS in server/store.ts, so tabs holding the old records
// start afresh, and add the new key's hash. Never change an existing one.
const SEEDS = {
  'review-desk:records:v1':
    '9cae303cd57b9f48d61236a1cc4749f8a62306a9cb20a71dd9e481186d87551d',
  'review-desk:records:v2':
    '00ee4ffb8f9112a73f9ff632d7bfac93ee3870fbcfb497cb6464d28fbdb4020a',
  'review-desk:records:v3':
    'b01c3b67c91317a584c220d44372276dd8aa768a2cf7ef750156002dcdbdb7fe',
  'review-desk:records:v4':
    '713d3ddbebd8412f53fd4a41abf9f1003f0a49bcfc7add1081ebd6871140fcbc',
}

test('the seed is the one its records key names', () => {
  const hash = createHash('sha256')
    .update(JSON.stringify(generate()))
    .digest('hex')
  assert.equal(
    SEEDS[RECORDS],
    hash,
    `the seed changed: bump RECORDS and add its hash, ${hash}`,
  )
})

test('every query key starts with review-desk, and a write refreshes each desk query and nothing else', async () => {
  assert.deepEqual(key('topics', 't-1'), ['review-desk', 'topics', 't-1'])
  assert.deepEqual(key(), ['review-desk'])
  const queryClient = new QueryClient()
  const desk = [key('topics'), key('topics', 't-1'), key('me')]
  for (const k of [...desk, ['elsewhere']]) queryClient.setQueryData(k, 1)
  const db = generate()
  const written = []
  const options = writeOptions(
    queryClient,
    async (change) => {
      written.push(change(db))
      return written.at(-1)
    },
    (d, notify) => setNotify(d, notify),
  )
  await options.mutationFn(['threads'])
  assert.deepEqual(written[0].notify, ['threads'])
  await options.onSuccess()
  for (const k of desk) {
    assert.equal(queryClient.getQueryState(k).isInvalidated, true, k.join())
  }
  assert.equal(queryClient.getQueryState(['elsewhere']).isInvalidated, false)
})

test('a stored notification set keeps only the kinds the desk knows', () => {
  assert.deepEqual(known(['votes', 'disagreements', 'stages']), [
    'disagreements',
  ])
  assert.deepEqual(known(['threads', 'disagreements']), [
    'threads',
    'disagreements',
  ])
})

/** Answers fetch from `files`, by path, as the sampler serves them. */
function serving(files) {
  const real = globalThis.fetch
  globalThis.fetch = async (url) =>
    url in files
      ? new globalThis.Response(files[url])
      : new globalThis.Response(null, { status: 404 })
  return () => (globalThis.fetch = real)
}

test('the evidence paper loads with its anchors, and each value read right is in its quote', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'review-desk-'))
  t.after(() => rmSync(dir, { recursive: true }))
  execFileSync('node', [join(root, 'scripts/evidence-paper.mjs'), dir])
  const manifest = JSON.parse(
    readFileSync(join(dir, 'evidence-paper.json'), 'utf8'),
  )
  t.after(
    serving({
      '/evidence/evidence-paper.json': JSON.stringify(manifest),
    }),
  )
  const db = generate()
  const paper = db.papers.find((p) => p.file === manifest.file)
  assert.ok(paper)
  const { source, anchors } = await fileOf(paper)
  assert.equal(source.sha256, manifest.sha256)
  assert.deepEqual(source.pdf, { url: manifest.file, sha256: manifest.sha256 })
  // The second of a disagreement's extractions is the misread one.
  const misread = new Set(db.disagreements.map((d) => d.extractions[1]))
  const anchored = db.extractions.filter((x) => x.anchor && !misread.has(x.id))
  assert.notEqual(anchored.length, 0)
  for (const { anchor, value } of anchored) {
    const quote = anchors[anchor]?.target.selector.find(
      (s) => s.type === 'TextQuoteSelector',
    )
    assert.ok(quote?.exact.includes(value), `${value} at ${anchor}`)
  }
})

test('a paper in /papers/ loads hashed from its bytes, and one with no file loads nothing', async (t) => {
  const bytes = new Uint8Array([37, 80, 68, 70])
  const db = generate()
  const paper = db.papers.find((p) => p.file?.startsWith('/papers/'))
  t.after(serving({ [paper.file]: bytes }))
  const { source, anchors } = await fileOf(paper)
  assert.equal(source.sha256, createHash('sha256').update(bytes).digest('hex'))
  assert.deepEqual(anchors, {})
  assert.equal(await fileOf(db.papers.find((p) => !p.file)), undefined)
})

/** The specifiers in CSS: an `@import` or a quoted `url(…)`, not a comment or a
 *  string that only looks like one. */
const cssSpecifiers = (source) => {
  const tokens =
    /\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|(?:@import\s*(?:url\(\s*)?|url\(\s*)(['"])(.*?)\1/g
  return [...source.matchAll(tokens)].flatMap((m) => (m[2] ? [m[2]] : []))
}

/** Every module a file names, read as syntax so a quoted `'from'` is not one:
 *  an import or re-export, an `import('…')` type or call,
 *  `import x = require('…')`, each path `import.meta.glob` is given, and the CSS
 *  specifiers of a .css file. A .astro file is read in its frontmatter and
 *  `<script>` blocks, and its `<style>` blocks as CSS. */
const specifiers = (source, path = 'file.tsx') => {
  if (path.endsWith('.css')) return cssSpecifiers(source)
  const blocks = path.endsWith('.astro')
    ? [
        ...source.matchAll(
          /^---\r?\n([\s\S]*?)\r?\n---$|<script\b[^>]*>([\s\S]*?)<\/script>|<style\b[^>]*>([\s\S]*?)<\/style>/gm,
        ),
      ]
    : // As an .astro match: the whole source stands in as its one code block.
      [[source, source]]
  const code = blocks.flatMap((m) => m[1] ?? m[2] ?? [])
  const styled = blocks.flatMap((m) => cssSpecifiers(m[3] ?? ''))
  const found = []
  const named = (node) => ts.isStringLiteralLike(node) && found.push(node.text)
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) named(node.moduleSpecifier)
    } else if (ts.isImportTypeNode(node)) {
      if (ts.isLiteralTypeNode(node.argument)) named(node.argument.literal)
    } else if (ts.isExternalModuleReference(node)) {
      named(node.expression)
    } else if (ts.isCallExpression(node)) {
      const { expression, arguments: args } = node
      if (expression.kind === ts.SyntaxKind.ImportKeyword) args.forEach(named)
      else if (
        ts.isPropertyAccessExpression(expression) &&
        expression.name.text === 'glob' &&
        ts.isMetaProperty(expression.expression) &&
        expression.expression.keywordToken === ts.SyntaxKind.ImportKeyword
      )
        args.forEach((arg) =>
          ts.isArrayLiteralExpression(arg)
            ? arg.elements.forEach(named)
            : named(arg),
        )
    }
    ts.forEachChild(node, visit)
  }
  for (const text of code)
    visit(
      ts.createSourceFile(
        path,
        text,
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TSX,
      ),
    )
  return [...found, ...styled]
}

test('the specifier scan takes syntax for a specifier and a string for none', () => {
  assert.deepEqual(
    specifiers(`const a = 'from'
const b = "import 'x'"
const c = \`from 'y'\`
// import z from 'comment'
export const d = <p>don't import 'w'</p>
`),
    [],
  )
  assert.deepEqual(
    specifiers(`import a from '../a'
import '../b'
export * from '../c'
const d = import('../d')
const e = import.meta.glob(['../e/*', '!../f'], { query: '?raw' })
type G = import('../g').G
import h = require('../h')
`),
    ['../a', '../b', '../c', '../d', '../e/*', '!../f', '../g', '../h'],
  )
  assert.deepEqual(
    specifiers(
      `---\r\nimport a from '../a'\r\n---\r\n<p>from 'x'</p>\n<script>\n  import '../b'\n</script>\n<style>@import '../c.css';</style>\n`,
      'page.astro',
    ),
    ['../a', '../b', '../c.css'],
  )
  assert.deepEqual(
    specifiers(
      `/* @import 'no'; */ @import '../a.css'; a { content: "url('no')"; background: url('../b.svg') }`,
      'app.css',
    ),
    ['../a.css', '../b.svg'],
  )
})

const sources = (dir) =>
  readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(astro|tsx?|css)$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => ({ path, source: readFileSync(path, 'utf8') }))

test('only the app’s page imports review-desk/', () => {
  const importers = [...sources('sampler/src'), ...sources('browser')]
    .filter(({ path }) => !inDesk(path))
    .filter(({ path, source }) =>
      specifiers(source, path).some(
        (s) => s.startsWith('.') && inDesk(join(dirname(path), s)),
      ),
    )
    .map(({ path }) => relative(root, path))
  assert.deepEqual(importers, ['sampler/src/pages/app/index.astro'])
})

/** The packages review-desk/ may use besides the library's public paths. */
const OWN = [
  'react',
  '@tanstack/react-query',
  '@tanstack/react-router',
  'react-hook-form',
  '@hookform/resolvers',
  'zod',
]

const manifest = (dir) =>
  JSON.parse(readFileSync(join(root, dir, 'package.json'), 'utf8'))

test('review-desk/ imports only its own files, the packages’ public paths and its own dependencies', () => {
  const published = ['packages/library-ui', 'packages/library-ui-astro']
    .map(manifest)
    .flatMap(({ name, exports }) =>
      Object.keys(exports).map(
        (path) =>
          new RegExp(
            `^${RegExp.escape(name + path.slice(1)).replace('\\*', '.+')}$`,
          ),
      ),
    )
  const strays = sources('sampler/src/review-desk').flatMap(
    ({ path, source }) =>
      specifiers(source, path)
        .filter((s) =>
          s.startsWith('.')
            ? !inDesk(join(dirname(path), s))
            : !published.some((pattern) => pattern.test(s)) &&
              !OWN.some((name) => s === name || s.startsWith(`${name}/`)),
        )
        .map((s) => `${relative(root, path)}: ${s}`),
  )
  assert.deepEqual(strays, [])
})

test('review-desk’s own dependencies are the root’s dev dependencies, and no package’s', () => {
  const { devDependencies } = manifest('.')
  assert.deepEqual(
    OWN.filter((name) => !(name in devDependencies)),
    [],
  )
  for (const dir of ['packages/library-ui', 'packages/library-ui-astro']) {
    const { dependencies = {} } = manifest(dir)
    assert.deepEqual(
      OWN.filter((name) => name in dependencies),
      [],
      dir,
    )
  }
})
