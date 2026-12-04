import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { inflateSync } from 'node:zlib'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { before, test } from 'node:test'
import {
  OPS,
  PDFDateString,
  getDocument,
} from 'pdfjs-dist/legacy/build/pdf.mjs'
import { PDFDocument, PDFHexString } from 'pdf-lib'
import { locate } from '@metacensus/library-ui/pdf/locate'
import { ocr, textLayer } from '@metacensus/library-ui/pdf/ocr'
import { fold, pageTexts } from '@metacensus/library-ui/pdf/text'
import { writeLayer } from '../packages/library-ui/dist/evidence/pdf/layer.js'
import { off, quarterEm } from './quads.mjs'

const producer = 'a test'

/** `pdf` opened in pdf.js, given to `use`, then destroyed. */
async function opened(pdf, use) {
  const loading = getDocument({ data: new Uint8Array(pdf) })
  try {
    return await use(await loading.promise)
  } finally {
    await loading.destroy()
  }
}

const textsOf = (pdf) =>
  opened(pdf, async (document) => {
    const text = pageTexts(document)
    const texts = []
    for (let page = 1; page <= document.numPages; page++)
      texts.push(await text(page))
    return texts
  })

/** A one-page scan of nothing: a white image. */
async function blank() {
  const doc = await PDFDocument.create()
  const page = doc.addPage([200, 200])
  const ref = doc.context.register(
    doc.context.flateStream(new Uint8Array(400 * 400).fill(255), {
      Type: 'XObject',
      Subtype: 'Image',
      Width: 400,
      Height: 400,
      ColorSpace: 'DeviceGray',
      BitsPerComponent: 8,
    }),
  )
  const name = page.node.newXObject('Im', ref)
  page.node.addContentStream(
    doc.context.register(
      doc.context.stream(`q 200 0 0 200 0 0 cm ${name} Do Q`),
    ),
  )
  return doc.save()
}

/** `info` but for what a text layer stamps. */
const kept = (info) =>
  Object.fromEntries(
    Object.entries(info).filter(
      ([key]) => !['Custom', 'ModDate'].includes(key),
    ),
  )

/** `pdf`'s cross-reference sections, newest first, each with its entries as
 *  [number, type, offset or stream, generation or index] and its trailer. */
function sections(pdf) {
  const text = Buffer.from(pdf).toString('latin1')
  const found = []
  let at = Number([...text.matchAll(/startxref\s+(\d+)/g)].at(-1)[1])
  while (!Number.isNaN(at)) {
    const here = text.slice(at)
    const entries = []
    let trailer
    if (here.startsWith('xref')) {
      const [table, rest] = here.split('trailer')
      let number
      for (const line of table.split('\n').slice(1)) {
        const [a, b, kind] = line.trim().split(' ')
        if (!kind) number = Number(a)
        else
          entries.push([number++, kind === 'n' ? 1 : 0, Number(a), Number(b)])
      }
      trailer = rest.split('startxref')[0]
    } else {
      const [head] = /^\d+ \d+ obj\s*<<[^]*?>>\s*stream\r?\n/.exec(here)
      trailer = head
      const length = Number(/\/Length (\d+)/.exec(head)[1])
      const data = inflateSync(
        Buffer.from(here.slice(head.length, head.length + length), 'latin1'),
      )
      const widths = /\/W \[\s*(\d+) (\d+) (\d+)\s*\]/.exec(head).slice(1)
      const size = Number(/\/Size (\d+)/.exec(head)[1])
      const index = /\/Index \[([\d\s]+)\]/
        .exec(head)?.[1]
        .trim()
        .split(/\s+/) ?? [0, size]
      let p = 0
      const next = (width) => {
        let v = 0
        for (let i = 0; i < width; i++) v = v * 256 + data[p++]
        return v
      }
      for (let i = 0; i < index.length; i += 2)
        for (let k = 0; k < Number(index[i + 1]); k++)
          entries.push([Number(index[i]) + k, ...widths.map(Number).map(next)])
    }
    found.push({ at, entries, trailer })
    at = Number(/\/Prev (\d+)/.exec(trailer)?.[1])
  }
  return found
}

const field = (trailer, key) =>
  new RegExp(`/${key}\\s*(\\[[^\\]]*\\]|\\d+)`)
    .exec(trailer)?.[1]
    .replace(/\s/g, '')

/** Checks `output` is `input` and one well-formed incremental update. */
function updates(input, output) {
  const [last] = sections(input)
  const [newest, ...older] = sections(output)
  const text = Buffer.from(output).toString('latin1')
  for (const [number, type, offset, generation] of newest.entries)
    if (type === 1)
      assert.match(
        text.slice(offset, offset + 32),
        new RegExp(`^${number} ${generation} obj`),
      )
  assert.equal(Number(field(newest.trailer, 'Prev')), last.at)
  assert.equal(older[0].at, last.at)
  const numbers = [newest, ...older].flatMap(({ entries }) =>
    entries.map(([number]) => number),
  )
  assert.equal(Number(field(newest.trailer, 'Size')), Math.max(...numbers) + 1)
  assert.equal(field(newest.trailer, 'ID'), field(last.trailer, 'ID'))
}

const id = '<0123456789ABCDEF0123456789ABCDEF>'

let start, values, classic, scans, stamped
before(async () => {
  start = new Date(Math.floor(Date.now() / 1000) * 1000)
  const corpus = mkdtempSync(join(tmpdir(), 'pdf-layer-'))
  execFileSync(process.execPath, [
    join(import.meta.dirname, '../scripts/pdf-corpus.mjs'),
    corpus,
  ])
  const read = (name) => ({
    bytes: new Uint8Array(readFileSync(join(corpus, `${name}.pdf`))),
    targets: JSON.parse(readFileSync(join(corpus, `${name}.json`), 'utf8'))
      .targets,
  })
  values = read('values')
  scans = read('scans')
  stamped = read('stamped')
  rmSync(corpus, { recursive: true })
  const resaved = await PDFDocument.load(values.bytes)
  const twin = PDFHexString.of(id.slice(1, -1))
  resaved.context.trailerInfo.ID = resaved.context.obj([twin, twin])
  classic = {
    ...values,
    bytes: await resaved.save({ useObjectStreams: false }),
  }
  for (const given of [values, classic, scans]) {
    given.buffer = Buffer.from(given.bytes)
    given.layered = await textLayer(given.buffer)
  }
  stamped.layered = await textLayer(stamped.bytes, { pages: [1, 2, 3] })
  values.words = await ocr(values.bytes)
})

test("the output's own text holds the words OCR reads on the textless page, and the other pages' text as before", async () => {
  for (const { bytes, layered } of [values, classic]) {
    assert.deepEqual(layered.pages, [4])
    assert.match(
      layered.tool,
      /^@metacensus\/library-ui@\S+; tesseract\.js@7\.\S+ eng \S+$/,
    )
    const [before, after] = [await textsOf(bytes), await textsOf(layered.bytes)]
    assert.equal(
      fold(after[3].text).folded,
      fold(values.words.pages[4].text).folded,
    )
    assert.deepEqual(
      after.slice(0, 3).map(({ text }) => text),
      before.slice(0, 3).map(({ text }) => text),
    )
  }
})

test("locate finds a word only in the scan's image in the output, with no words, within a quarter em", async () => {
  const [phrase] = values.targets
  const exact = { exact: phrase.text }
  for (const { layered } of [values, classic]) {
    const anchor = await locate(layered.bytes, exact, { producer })
    assert.ok(off(anchor.target.selector[0].quads, [phrase]) <= quarterEm)
  }
  assert.deepEqual(await locate(values.bytes, exact, { producer }), {
    reason: 'no-text',
    pages: [4],
  })
})

test('a scan painted a quarter turn, or on a page shown one, carries its words on their truth', async () => {
  assert.deepEqual(scans.layered.pages, [1, 2])
  const texts = await textsOf(scans.layered.bytes)
  for (const target of scans.targets) {
    const { runs } = texts[target.page - 1]
    const quads = runs.map(({ page, quad }) => ({ page, points: quad }))
    assert.ok(off(quads, [target]) <= quarterEm, `page ${target.page}`)
  }
  assert.equal(texts[2].text, '')
})

test('named pages are read even when they have text', async () => {
  assert.deepEqual(stamped.layered.pages, [1, 2, 3])
  const [, target] = stamped.targets
  const anchor = await locate(
    stamped.layered.bytes,
    { exact: target.text },
    { producer },
  )
  assert.ok(off(anchor.target.selector[0].quads, [target]) <= quarterEm)
})

test('pages that are empty or name a page the PDF lacks throw a RangeError', async () => {
  for (const pages of [[], [0], [5], [1.5]])
    await assert.rejects(textLayer(values.bytes, { pages }), RangeError)
})

test('an encrypted PDF, or one whose last startxref points at no section, throws', async () => {
  const doc = await PDFDocument.load(values.bytes)
  doc.context.trailerInfo.Encrypt = doc.context.obj({ Filter: 'Standard' })
  await assert.rejects(textLayer(await doc.save()), /encrypted/i)
  const text = Buffer.from(values.bytes).toString('latin1')
  const broken = Buffer.from(
    text.replace(/startxref\s+\d+(\s*%%EOF\s*)$/, 'startxref\n0$1'),
    'latin1',
  )
  await assert.rejects(
    writeLayer(broken, values.words),
    /no cross-reference section/,
  )
})

test('a character the font has no glyph for is left out, and a word left empty is skipped', async () => {
  const [{ points }] = values.targets
  const run = (start, str) => ({
    page: 4,
    start,
    str,
    quad: points,
    font: 'sans-serif',
  })
  const words = {
    tool: 'a test',
    pages: {
      4: { text: 'שלום TI漢LE\n', runs: [run(0, 'שלום'), run(5, 'TI漢LE')] },
    },
  }
  const { bytes } = await writeLayer(values.bytes, words)
  const texts = await textsOf(bytes)
  assert.equal(fold(texts[3].text).folded, 'TILE')
})

test('each update is well formed over either cross-reference form, an /ID carried over, and over an earlier update', async () => {
  for (const { bytes, layered } of [values, classic]) {
    updates(bytes, layered.bytes)
    const again = await writeLayer(layered.bytes, values.words)
    updates(layered.bytes, again.bytes)
    assert.equal(sections(again.bytes).length, 3)
  }
  assert.equal(
    field(sections(classic.layered.bytes)[0].trailer, 'ID'),
    `[${id}${id}]`,
  )
})

test('it refuses its own output, a PDF with text on every page and none named, and a scan OCR reads nothing on', async () => {
  for (const { layered } of [values, classic, stamped])
    assert.deepEqual(await textLayer(layered.bytes), {
      refused: 'marked',
      mark: layered.tool,
    })
  assert.deepEqual(await textLayer(stamped.bytes), { refused: 'text' })
  assert.deepEqual(await textLayer(await blank()), {
    refused: 'unread',
    pages: [1],
  })
})

test("the original's bytes are untouched, and the output opens in pdf.js with its mark", async () => {
  for (const { bytes, buffer, layered } of [values, classic, scans]) {
    assert.ok(buffer.equals(bytes))
    assert.deepEqual(layered.bytes.subarray(0, bytes.length), bytes)
    const [pages, was] = await opened(bytes, async (document) => [
      document.numPages,
      (await document.getMetadata()).info,
    ])
    await opened(layered.bytes, async (document) => {
      assert.equal(document.numPages, pages)
      for (let page = 1; page <= pages; page++) {
        const proxy = await document.getPage(page)
        const { fnArray, argsArray } = await proxy.getOperatorList()
        await proxy.getTextContent()
        if (layered.pages.includes(page))
          assert.ok(
            fnArray.some(
              (op, i) =>
                op === OPS.setTextRenderingMode && argsArray[i][0] === 3,
            ),
            `page ${page}`,
          )
      }
      const { info } = await document.getMetadata()
      assert.equal(info.Custom.get('MetaCensusTextLayer'), layered.tool)
      const date = info.Custom.get('MetaCensusTextLayerDate')
      assert.equal(info.Custom.size, 2)
      assert.equal(info.ModDate, date)
      assert.ok(PDFDateString.toDateObject(date) >= start)
      assert.deepEqual(kept(info), kept(was))
    })
  }
})
