import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { before, test } from 'node:test'
import { PdfAnchor } from '@metacensus/library-ui/pdf/anchor'
import { locate } from '@metacensus/library-ui/pdf/locate'
import { ocr, Words } from '@metacensus/library-ui/pdf/ocr'
import { off, quarterEm } from './quads.mjs'

let bytes, phrase, words, scans, stamped, columns
before(async () => {
  const corpus = mkdtempSync(join(tmpdir(), 'pdf-ocr-'))
  execFileSync(process.execPath, [
    join(import.meta.dirname, '../scripts/pdf-corpus.mjs'),
    corpus,
  ])
  bytes = new Uint8Array(readFileSync(join(corpus, 'values.pdf')))
  ;[phrase] = JSON.parse(
    readFileSync(join(corpus, 'values.json'), 'utf8'),
  ).targets
  scans = {
    words: await ocr(new Uint8Array(readFileSync(join(corpus, 'scans.pdf')))),
    targets: JSON.parse(readFileSync(join(corpus, 'scans.json'), 'utf8'))
      .targets,
  }
  const stamp = new Uint8Array(readFileSync(join(corpus, 'stamped.pdf')))
  stamped = {
    bytes: stamp,
    unnamed: await ocr(stamp),
    words: await ocr(stamp, { pages: [1, 2, 3] }),
    targets: JSON.parse(readFileSync(join(corpus, 'stamped.json'), 'utf8'))
      .targets,
  }
  columns = {
    words: await ocr(new Uint8Array(readFileSync(join(corpus, 'columns.pdf')))),
    target: JSON.parse(readFileSync(join(corpus, 'columns.json'), 'utf8'))
      .targets[0],
  }
  rmSync(corpus, { recursive: true })
  words = await ocr(bytes)
})

const producer = 'a test'
const at = (what, options) => locate(bytes, what, { producer, ...options })

test('OCR reads the words on the scanned page alone, each with a quad and a confidence', () => {
  assert.deepEqual(Object.keys(words.pages), ['4'])
  const { text, runs } = words.pages[4]
  assert.equal(text, 'THE TILE FELL\n')
  for (const run of runs) {
    assert.equal(run.quad.length, 8)
    assert.ok(run.confidence > 0 && run.confidence <= 1, run.str)
  }
  assert.match(words.tool, /^tesseract\.js@7\./)
})

test('a quote on the scanned page is located through its words, within a quarter em, as the engine measured it', async () => {
  for (const given of [words, JSON.parse(JSON.stringify(words))]) {
    const anchor = await at({ exact: phrase.text }, { words: given })
    assert.deepEqual(PdfAnchor.parse(anchor), anchor)
    assert.ok(off(anchor.target.selector[0].quads, [phrase]) <= quarterEm)
    assert.equal(anchor.body.tool, words.tool)
    assert.ok(anchor.body.confidence > 0 && anchor.body.confidence <= 1)
  }
})

test('with words, a quote no page holds is missing; with none for the scan, it stays unread', async () => {
  const absent = { exact: 'absent' }
  assert.deepEqual(await at(absent, { words }), { reason: 'missing' })
  const empty = { ...words, pages: { 4: { text: '', runs: [] } } }
  assert.deepEqual(await at(absent, { words: empty }), {
    reason: 'no-text',
    pages: [4],
  })
})

test('with words, a value on a page of its own text is located as before', async () => {
  for (const value of ['7', '2019']) {
    const anchor = await at({ value }, { words })
    assert.deepEqual(anchor.body, {
      ...(await at({ value })).body,
      time: anchor.body.time,
    })
    assert.equal(anchor.target.selector[1].exact, value)
  }
})

test("a scan painted a quarter turn, or on a page shown one, is read on its truth, and a stamp's image is not read", () => {
  assert.deepEqual(Object.keys(scans.words.pages), ['1', '2'])
  for (const target of scans.targets) {
    const { text, runs } = scans.words.pages[target.page]
    assert.equal(text, 'TILE\n')
    const quads = runs.map(({ page, quad }) => ({ page, points: quad }))
    assert.ok(off(quads, [target]) <= quarterEm, `page ${target.page}`)
  }
})

test('on a scan whose pages are stamped with text, OCR reads the pages named, and none unnamed', () => {
  assert.deepEqual(stamped.unnamed.pages, {})
  assert.deepEqual(Object.keys(stamped.words.pages), ['1', '2', '3'])
  for (const target of stamped.targets)
    assert.equal(stamped.words.pages[target.page].text, `${target.text}\n`)
})

test('a word only in the images of stamped pages is located through their words, and missing without them', async () => {
  const [, target] = stamped.targets
  const exact = { exact: target.text }
  const anchor = await locate(stamped.bytes, exact, {
    producer,
    words: stamped.words,
  })
  assert.ok(off(anchor.target.selector[0].quads, [target]) <= quarterEm)
  assert.equal(anchor.body.tool, stamped.words.tool)
  assert.deepEqual(await locate(stamped.bytes, exact, { producer }), {
    reason: 'missing',
  })
})

test('a two-column scan is read down each column in turn, not across the gutter', () => {
  assert.equal(columns.words.pages[1].text, `${columns.target.text}\n`)
})

test('a stored Words parses, and a malformed one does not', () => {
  const stored = JSON.parse(JSON.stringify(stamped.words))
  assert.deepEqual(Words.parse(stored), stored)
  const page = stored.pages[1]
  for (const malformed of [
    { ...stored, tool: undefined },
    { ...stored, pages: { 0: page } },
    {
      ...stored,
      pages: { 1: { ...page, runs: [{ ...page.runs[0], quad: [0] }] } },
    },
    { ...stored, pages: { '01': page } },
    { ...stored, pages: { 2: page } },
  ])
    assert.equal(Words.safeParse(malformed).success, false)
})

test('ocr and locate read a Buffer, and leave its bytes as given', async () => {
  const buffer = Buffer.from(stamped.bytes)
  const words = await ocr(buffer, { pages: [2] })
  assert.deepEqual(words.pages, { 2: stamped.words.pages[2] })
  const anchor = await locate(buffer, { exact: 'FILE' }, { producer, words })
  assert.equal(anchor.body.method, 'locate')
  assert.ok(buffer.equals(stamped.bytes))
})
