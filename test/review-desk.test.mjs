// Review desk's fake server: its records, the rules that tie them together,
// the papers it loads, and the app's boundary.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, sep } from 'node:path'
import { test } from 'node:test'
import { fileOf } from '../sampler/src/review-desk/server/files.ts'
import {
  comment,
  extract,
  Held,
  invite,
  openDisagreements,
  openThreads,
  publish,
  resolveDisagreement,
  resolveThread,
  setNotify,
  signOff,
  stageOf,
  tally,
  vote,
} from '../sampler/src/review-desk/server/rules.ts'
import { generate } from '../sampler/src/review-desk/server/seed.ts'
import {
  createStore,
  RECORDS,
} from '../sampler/src/review-desk/server/store.ts'

const root = join(import.meta.dirname, '..')
const desk = join(root, 'sampler/src/review-desk')
/** Whether a path is review-desk/ or in it. */
const inDesk = (path) => path === desk || path.startsWith(desk + sep)
const stamp = { by: 'pe-1', at: '2026-12-07T09:00:00.000Z' }
/** The first topic in a stage, by the records' own words. */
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
  assert.throws(
    () =>
      vote(db, {
        ...stamp,
        by: 'no-such-person',
        topic: inStage(db, 'voting').id,
        choice: 'for',
      }),
    /no-such-person/,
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
  assert.throws(
    () => comment(db, open.id, { ...stamp, by: 'no-such', body: 'x' }),
    /no-such/,
  )
})

test('two people reading one field differently make a disagreement, once while it is open', () => {
  const db = generate()
  const paper = db.papers.find((p) => p.topic === inStage(db, 'scoping').id)
  const read = (by, value) => ({
    paper: paper.id,
    field: 'participants',
    value,
    by,
    at: stamp.at,
  })
  const agreed = extract(extract(db, read('pe-2', '120')), read('pe-3', '120'))
  assert.equal(agreed.disagreements.length, db.disagreements.length)
  assert.equal(agreed.extractions.length, db.extractions.length + 2)

  const split = extract(agreed, read('pe-3', '210'))
  const [made] = split.disagreements.slice(db.disagreements.length)
  assert.deepEqual(
    made.extractions.map(
      (id) => split.extractions.find((x) => x.id === id).value,
    ),
    ['120', '210'],
  )
  const again = extract(split, read('pe-2', '999'))
  assert.equal(again.disagreements.length, split.disagreements.length)
  const settled = resolveDisagreement(again, made.id, {
    ...stamp,
    value: '120',
  })
  assert.equal(
    extract(settled, read('pe-3', '7')).disagreements.length,
    settled.disagreements.length + 1,
  )
})

test('the seeded disagreements are what recording its extractions makes', () => {
  const db = generate()
  const replayed = db.extractions.reduce(
    // extract numbers each read as the seed does, so the seed's id goes.
    (d, read) => extract(d, without(read, 'id')),
    { ...db, extractions: [], disagreements: [] },
  )
  assert.deepEqual(replayed.extractions, db.extractions)
  assert.deepEqual(
    replayed.disagreements,
    db.disagreements.map((d) => without(d, 'resolved')),
  )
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
  })
  assert.throws(() => invite(invited, person), Held)
  assert.deepEqual(setNotify(db, ['votes', 'votes', 'stages']).notify, [
    'votes',
    'stages',
  ])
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
  const notify = ['stages']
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

/** Every module a source names: `from '…'`, `import '…'`, `import('…')`, a
 *  CSS `@import url(…)`, and each path `import.meta.glob` is given. */
const specifiers = (source) => [
  ...[
    ...source.matchAll(/(?:from|import)\s*(?:\(|url\()?\s*['"]([^'"]+)['"]/g),
  ].map(([, specifier]) => specifier),
  ...[...source.matchAll(/import\.meta\.glob\b[^(]*\(([^)]*)\)/g)].flatMap(
    ([, args]) => [...args.matchAll(/['"]([^'"]+)['"]/g)].map(([, s]) => s),
  ),
]

/** Each source file under a directory, as its path and its text. */
const sources = (dir) =>
  readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(astro|tsx?|css)$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => ({ path, source: readFileSync(path, 'utf8') }))

test('only the app’s page imports review-desk/', () => {
  const importers = [...sources('sampler/src'), ...sources('browser')]
    .filter(({ path }) => !inDesk(path))
    .filter(({ path, source }) =>
      specifiers(source).some(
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
      specifiers(source)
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
