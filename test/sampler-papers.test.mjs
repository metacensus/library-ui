import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, before, test } from 'node:test'
import Ajv2020 from 'ajv/dist/2020.js'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { papers } from '../sampler/src/pdf/papers.ts'
import { generate } from '../scripts/sampler-papers/papers.mjs'
import schema from '@metacensus/library-ui/pdf/anchor.schema.json' with { type: 'json' }

const fonts = join(
  dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json')),
  'standard_fonts/',
)

let generated
let dirs

before(async () => {
  dirs = [0, 1].map(() => mkdtempSync(join(tmpdir(), 'sampler-papers-')))
  generated = await Promise.all(dirs.map((dir) => generate(dir)))
})

after(() => dirs.forEach((dir) => rmSync(dir, { recursive: true })))

const byId = () => Object.fromEntries(generated[0].map((p) => [p.id, p]))
const strip = (text) => text.replace(/\s/g, '')

/** A paper's page texts, and its page sizes, as pdf.js reads the file. */
async function read(file) {
  const loading = getDocument({
    data: new Uint8Array(readFileSync(join(dirs[0], file))),
    standardFontDataUrl: fonts,
    verbosity: 0,
  })
  const doc = await loading.promise
  const pages = []
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n)
    const { items } = await page.getTextContent()
    pages.push({
      text: items.map((item) => ('str' in item ? item.str : '')).join(' '),
      view: page.view,
      rotate: page.rotate,
    })
  }
  await loading.destroy()
  return pages
}

const quotes = ({ anchor: { target } }) => ({
  quote: target.selector.find((s) => s.type === 'TextQuoteSelector'),
  pages: target.selector.flatMap((s) => (s.quads ?? []).map((q) => q.page)),
})

test('the papers are the same bytes on every run', () => {
  assert.deepEqual(generated[1], generated[0])
  assert.deepEqual(
    generated[0].map(({ id }) => id),
    papers.map(({ id }) => id),
  )
})

test('the data file holds each paper as the generator made it', () => {
  const made = byId()
  for (const paper of papers) {
    const { sha256, pages } = made[paper.id]
    assert.deepEqual(
      { sha256: paper.sha256, pages: paper.pages },
      { sha256, pages },
      `${paper.id}: its sha256 or pages are stale; the file is now ${sha256}`,
    )
  }
})

test('each mark is the anchor the generator made, and validates', () => {
  const made = byId()
  const valid = new Ajv2020().compile(schema)
  for (const mark of papers.flatMap((paper) => paper.marks)) {
    const [from, key] = mark.id.split(':')
    const expected = made[from].anchors[key]
    assert.deepEqual(
      mark.anchor,
      expected,
      `${mark.id} is stale; its anchor is now ${JSON.stringify(expected)}`,
    )
    assert.ok(valid(mark.anchor), `${mark.id}: ${JSON.stringify(valid.errors)}`)
  }
})

test('pdf.js reads each paper as the data file says', async () => {
  for (const paper of papers) {
    const pages = await read(paper.file)
    assert.deepEqual(
      pages.map(({ view, rotate }) => ({ view, rotate })),
      paper.pages,
      `${paper.id}: page sizes and rotations`,
    )
    const text = pages.map((page) => page.text)
    if (paper.id === 'scan-plain')
      assert.deepEqual(text.map(strip), ['', ''], 'scan-plain has no text')
    if (paper.id === 'scan-text')
      assert.ok(
        text.every((t) => strip(t)),
        'scan-text has a text layer',
      )
    for (const mark of paper.marks) {
      const { quote, pages: on } = quotes(mark)
      if (paper.id === 'two-column-revised' || !quote) continue
      // One includes on the pages the anchor names: a check of the
      // generator's claim, not a locator.
      const where = text.slice(Math.min(...on) - 1, Math.max(...on))
      const context = (quote.prefix ?? '') + quote.exact + (quote.suffix ?? '')
      assert.ok(
        strip(where.join(' ')).includes(strip(context)),
        `${mark.id}: "${context}" is not on page ${on}`,
      )
    }
  }
})

test('the second edition keeps every phrase but the one it rewords', async () => {
  const first = papers.find(({ id }) => id === 'two-column')
  const revised = papers.find(({ id }) => id === 'two-column-revised')
  const text = strip((await read(revised.file)).map((p) => p.text).join(' '))
  const missing = first.marks
    .filter((mark) => quotes(mark).quote)
    .filter((mark) => !text.includes(strip(quotes(mark).quote.exact)))
  assert.deepEqual(
    missing.map(({ id }) => id),
    ['two-column:method'],
  )
})

test('the marks show every look, a colour, a badge, a tag, and marks no quote can reanchor', () => {
  const marks = papers.flatMap((paper) => paper.marks)
  assert.deepEqual([...new Set(marks.map((mark) => mark.look))].sort(), [
    'dashed',
    'fill',
    'outline',
    'underline',
  ])
  for (const field of ['color', 'badge', 'tag'])
    assert.ok(
      marks.some((mark) => mark[field]),
      `a mark with a ${field}`,
    )
  assert.ok(
    marks.some((mark) => mark.badge && mark.tag),
    'a mark with both a badge and a tag',
  )
  const first = papers.find(({ id }) => id === 'two-column')
  assert.ok(
    first.marks.some((mark) => !quotes(mark).quote),
    'a mark with no quote, an orphan on the second edition',
  )
})
