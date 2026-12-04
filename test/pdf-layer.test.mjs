import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { before, test } from 'node:test'
import { OPS, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { PDFDocument } from 'pdf-lib'
import { locate } from '@metacensus/library-ui/pdf/locate'
import { ocr, textLayer } from '@metacensus/library-ui/pdf/ocr'
import { fold, pageTexts } from '@metacensus/library-ui/pdf/text'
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

let values, classic, scans, stamped
before(async () => {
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
  classic = {
    ...values,
    bytes: await (
      await PDFDocument.load(values.bytes)
    ).save({ useObjectStreams: false }),
  }
  for (const given of [values, classic, scans]) {
    given.buffer = Buffer.from(given.bytes)
    given.layered = await textLayer(given.buffer)
  }
  stamped.layered = await textLayer(stamped.bytes, { pages: [1, 2, 3] })
})

test("the output's own text holds the words OCR reads on the textless page, and the other pages' text as before", async () => {
  for (const { bytes, layered } of [values, classic]) {
    assert.deepEqual(layered.pages, [4])
    assert.match(
      layered.tool,
      /^@metacensus\/library-ui@\S+; tesseract\.js@7\.\S+ eng \S+$/,
    )
    const [before, after] = [await textsOf(bytes), await textsOf(layered.bytes)]
    const words = await ocr(bytes)
    assert.equal(fold(after[3].text).folded, fold(words.pages[4].text).folded)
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
      assert.deepEqual(
        info.Custom,
        new Map([['MetaCensusTextLayer', layered.tool]]),
      )
      assert.ok(info.ModDate)
      assert.deepEqual(kept(info), kept(was))
    })
  }
})
