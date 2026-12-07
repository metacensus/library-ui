// Review desk's fake server: its records, the rules that tie them together,
// the papers it loads, and the app's boundary.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { test } from 'node:test'
import { fileOf } from '../sampler/src/review-desk/server/files.ts'
import {
  Held,
  openDisagreements,
  openThreads,
  publish,
  resolveDisagreement,
  resolveThread,
  signOff,
  stageOf,
  tally,
  vote,
} from '../sampler/src/review-desk/server/rules.ts'
import { generate } from '../sampler/src/review-desk/server/seed.ts'

const root = join(import.meta.dirname, '..')
const desk = join(root, 'sampler/src/review-desk')
const stamp = { by: 'pe-1', at: '2026-12-07T09:00:00.000Z' }
/** The first topic in a stage, by the records' own words. */
const inStage = (db, stage) => db.topics.find((t) => stageOf(t) === stage)

test('the records are the same on every call, and every reference resolves', () => {
  const db = generate()
  assert.deepEqual(generate(), db)
  const ids = (key) => new Set(db[key].map((r) => r.id))
  const subjects = {
    paper: ids('papers'),
    extraction: ids('extractions'),
    protocol: ids('protocols'),
  }
  const known = new Set(
    ['people', 'topics', 'papers', 'extractions', 'protocols'].flatMap(
      (key) => [...ids(key)],
    ),
  )
  const dangling = [
    db.me,
    ...db.topics.flatMap((t) => [t.lead, ...t.stages.map((s) => s.by)]),
    ...db.votes.flatMap((v) => [v.by, v.topic]),
    ...db.threads.flatMap((t) => [t.topic, ...t.comments.map((c) => c.by)]),
    ...db.papers.map((p) => p.topic),
    ...db.extractions.flatMap((x) => [x.paper, x.by]),
    ...db.disagreements.flatMap((d) => [d.paper, ...d.extractions]),
    ...db.protocols.flatMap((p) => [p.topic, p.by]),
  ].filter((id) => !known.has(id))
  assert.deepEqual(dangling, [])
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

/** Every module a source names: `from '…'`, `import '…'` and `import('…')`. */
const specifiers = (source) =>
  [...source.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map(
    ([, specifier]) => specifier,
  )

/** Each source file under a directory, as its path and its text. */
const sources = (dir) =>
  readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(astro|tsx?)$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => ({ path, source: readFileSync(path, 'utf8') }))

test('only the app’s page imports review-desk/', () => {
  const importers = [...sources('sampler/src'), ...sources('browser')]
    .filter(({ path }) => !path.startsWith(desk))
    .filter(({ path, source }) =>
      specifiers(source).some(
        (s) => s.startsWith('.') && join(dirname(path), s).startsWith(desk),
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
            ? !join(dirname(path), s).startsWith(desk)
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
