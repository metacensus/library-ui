import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { after, before, test } from 'node:test'
import { PdfAnchor } from '@metacensus/library-ui/pdf/anchor'
import { locate } from '@metacensus/library-ui/pdf/locate'
import manifest from '@metacensus/library-ui/package.json' with { type: 'json' }

/** The corpus's font size over 4, in pt. */
const quarterEm = 24 / 4

let corpus
before(() => {
  corpus = mkdtempSync(join(tmpdir(), 'pdf-locate-'))
  execFileSync(process.execPath, [
    join(import.meta.dirname, '../scripts/pdf-corpus.mjs'),
    corpus,
  ])
})
after(() => rmSync(corpus, { recursive: true }))

function open(name) {
  const bytes = new Uint8Array(readFileSync(join(corpus, `${name}.pdf`)))
  const { targets } = JSON.parse(
    readFileSync(join(corpus, `${name}.json`), 'utf8'),
  )
  return { bytes, targets }
}

const producer = 'a test'
const at = (bytes, what) => locate(bytes, what, { producer })

const quadsOf = (anchor) => anchor.target.selector[0].quads
const quoteOf = (anchor) => anchor.target.selector[1]

/** How far apart, in pt, the bounds of two sets of quads lie at most. */
function off(a, b) {
  const bounds = (quads) => {
    const xs = quads.flatMap(({ points }) => points.filter((_, i) => !(i % 2)))
    const ys = quads.flatMap(({ points }) => points.filter((_, i) => i % 2))
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  }
  const [x, y] = [bounds(a), bounds(b)]
  return Math.max(...x.map((v, i) => Math.abs(v - y[i])))
}

test('each target of edition 1 is located within a quarter em, as a valid anchor of the file with its context', async () => {
  const { bytes, targets } = open('edition-1')
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  for (const target of targets) {
    const anchor = await at(bytes, { exact: target.text })
    assert.deepEqual(PdfAnchor.parse(anchor), anchor, target.text)
    const { time, ...body } = anchor.body
    assert.deepEqual(body, {
      producer,
      method: 'locate',
      tool: `${manifest.name}@${manifest.version}`,
      confidence: 1,
    })
    assert.equal(new Date(time).toISOString(), time)
    assert.equal(anchor.target.source.sha256, sha256)
    assert.deepEqual(
      anchor.target.selector.map((s) => s.type),
      ['PdfQuadSelector', 'TextQuoteSelector'],
    )
    assert.ok(off(quadsOf(anchor), [target]) <= quarterEm, target.text)
  }
  const { prefix, suffix } = quoteOf(await at(bytes, { exact: 'final' }))
  assert.equal(prefix, 'The ')
  assert.equal(suffix, ' count held,\nas the ledger shows')
})

test("edition 2's targets are located in edition 1's spelling, keeping it", async () => {
  const first = open('edition-1')
  const { bytes, targets } = open('edition-2')
  for (const [i, target] of first.targets.entries()) {
    const anchor = await at(bytes, { exact: target.text })
    assert.equal(quoteOf(anchor).exact, target.text)
    assert.ok(off(quadsOf(anchor), [targets[i]]) <= quarterEm, target.text)
  }
})

test('a word broken by a soft hyphen is located', async () => {
  const { bytes, targets } = open('hyphens')
  for (const [exact, target] of [
    ['highlighted', targets[0]],
    ['reanchor', targets[1]],
  ])
    assert.ok(off(quadsOf(await at(bytes, { exact })), [target]) <= quarterEm)
})

test('a quote the text does not hold is missing', async () => {
  assert.deepEqual(await at(open('edition-1').bytes, { exact: 'absent' }), {
    reason: 'missing',
  })
})

test('a quote said twice marks the first at a confidence of one half, unless its context picks one', async () => {
  const { bytes, targets } = open('edition-2')
  const red = [targets[2]]
  const either = await at(bytes, { exact: 'pages 3-5' })
  assert.equal(either.body.confidence, 0.5)
  assert.ok(off(quadsOf(either), red) <= quarterEm)
  const listed = await at(bytes, { exact: 'pages 3-5', prefix: 'list ' })
  assert.equal(listed.body.confidence, 1)
  assert.ok(off(quadsOf(listed), red) > 4 * quarterEm)
  assert.match(quoteOf(listed).prefix, /list $/)
})

test('a value is located on its printed form, as that quote is, and never inside another word or number', async () => {
  const { bytes } = open('values')
  // pdf.js reads the no-break space as a space.
  for (const [value, printed] of [
    ['-1234.5', '−1,234.5'],
    ['0.05', '0·05'],
    ['12345', '12 345'],
  ]) {
    const anchor = await at(bytes, { value })
    assert.equal(quoteOf(anchor).exact, printed, value)
    assert.equal(anchor.body.confidence, 1, value)
    const quoted = await at(bytes, { exact: printed })
    assert.deepEqual(quadsOf(anchor), quadsOf(quoted), value)
  }
  for (const value of ['2', '6', '-5'])
    assert.deepEqual(
      await at(bytes, { value }),
      { reason: 'no-text', pages: [4] },
      value,
    )
  assert.equal((await at(bytes, { value: '42' })).body.confidence, 0.5)
})

test('a miss on a document with a page of no text names that page', async () => {
  assert.deepEqual(await at(open('scan').bytes, { exact: 'TILE' }), {
    reason: 'no-text',
    pages: [1],
  })
  assert.deepEqual(await at(open('values').bytes, { exact: 'absent' }), {
    reason: 'no-text',
    pages: [4],
  })
})

test('an empty quote or a value that is no number throws, and the bytes stay as given', async () => {
  const { bytes } = open('edition-1')
  const copy = bytes.slice()
  await assert.rejects(at(bytes, { exact: ' ­' }), RangeError)
  await assert.rejects(at(bytes, { value: 'abc' }), RangeError)
  await at(bytes, { exact: 'final' })
  assert.deepEqual(bytes, copy)
})
