import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { after, before, test } from 'node:test'
import fontkit from '@pdf-lib/fontkit'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import {
  charsOf,
  find,
  fold,
  occurrencesIn,
  pageTexts,
  quadsBetween,
  reanchor,
} from '@metacensus/library-ui/pdf/text'
import { off, quarterEm } from './quads.mjs'

const fonts = join(
  dirname(
    createRequire(import.meta.url).resolve(
      'pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf',
    ),
  ),
  '/',
)
// Exact for the corpus: pdf.js draws Helvetica with Liberation Sans, and the
// embedded files carry it.
const liberation = fontkit.create(
  readFileSync(join(fonts, 'LiberationSans-Regular.ttf')),
)
const measure = (text) => liberation.layout(text).advanceWidth

let corpus
const loadings = []
before(() => {
  corpus = mkdtempSync(join(tmpdir(), 'pdf-text-'))
  execFileSync(process.execPath, [
    join(import.meta.dirname, '../scripts/pdf-corpus.mjs'),
    corpus,
  ])
})
after(async () => {
  await Promise.all(loadings.map((loading) => loading.destroy()))
  rmSync(corpus, { recursive: true })
})

async function open(name) {
  const loading = getDocument({
    data: new Uint8Array(readFileSync(join(corpus, `${name}.pdf`))),
    standardFontDataUrl: fonts,
  })
  loadings.push(loading)
  const document = await loading.promise
  const { targets } = JSON.parse(
    readFileSync(join(corpus, `${name}.json`), 'utf8'),
  )
  return { document, text: pageTexts(document), targets }
}

test('fold folds ligatures, quotes, dashes and hyphens, and maps back', () => {
  const folds = {
    ﬁnd: 'find',
    '“held” ‘it’': `"held"'it'`,
    '3–5 −1': '3-5-1',
    're­anchor': 'reanchor',
    'high-\nlighted': 'highlighted',
    'high-': 'high',
    'well-known': 'well-known',
  }
  for (const [text, folded] of Object.entries(folds))
    assert.equal(fold(text).folded, folded, JSON.stringify(text))
  const { folded, spans } = fold('a ﬁ-\nb')
  assert.equal(folded, 'afib')
  assert.deepEqual(spans, [
    [0, 1],
    [2, 3],
    [2, 3],
    [5, 6],
  ])
})

for (const copy of ['edition-1-copy', 'edition-2'])
  test(`each target of edition 1 reanchors on ${copy}, within a quarter em of its truth`, async () => {
    const first = await open('edition-1')
    const second = await open(copy)
    assert.notDeepEqual(
      readFileSync(join(corpus, `${copy}.pdf`)),
      readFileSync(join(corpus, 'edition-1.pdf')),
    )
    for (const [i, target] of first.targets.entries()) {
      const truth = second.targets[i]
      const quads = await reanchor(
        { exact: target.text },
        [target],
        second.document.numPages,
        second.text,
        measure,
      )
      assert.ok(quads, target.text)
      assert.deepEqual(new Set(quads.map((q) => q.page)), new Set([truth.page]))
      assert.ok(off(quads, [truth]) <= quarterEm, target.text)
    }
  })

test('a word broken by a soft hyphen is found on its target', async () => {
  const { document, text, targets } = await open('hyphens')
  const [broken, inside] = targets
  for (const [exact, target] of [
    ['highlighted', broken],
    ['high­lighted', broken],
    ['reanchor', inside],
    ['re­anchor', inside],
  ]) {
    const quads = await reanchor(
      { exact },
      [target],
      document.numPages,
      text,
      measure,
    )
    assert.ok(quads, exact)
    assert.ok(off(quads, [target]) <= quarterEm, exact)
  }
})

test('find returns every occurrence of a quote, the one its context agrees with first', async () => {
  const { text, targets } = await open('edition-2')
  const said = targets[2]
  const pages = [said.page]
  const either = await find({ exact: said.text }, pages, text, { measure })
  assert.equal(either.length, 2)
  const [{ quads: red }] = await find(
    { exact: said.text, prefix: 'See ', suffix: ' for the' },
    pages,
    text,
    { measure },
  )
  assert.ok(off(red, [said]) <= quarterEm)
  const [{ quads: listed }] = await find(
    { exact: said.text, prefix: 'list ', suffix: ' again.' },
    pages,
    text,
    { measure },
  )
  assert.ok(off(listed, [said]) > 4 * quarterEm)
})

test('quadsBetween places a slice by the widths its measure gives', () => {
  const run = {
    page: 1,
    start: 0,
    str: 'abcd',
    quad: [0, 0, 100, 0, 100, 10, 0, 10],
    font: 'any',
  }
  // `a` is as wide as the other three together.
  const [{ points }] = quadsBetween([run], 0, 1, (s) =>
    [...s].reduce((w, c) => w + (c === 'a' ? 3 : 1), 0),
  )
  assert.deepEqual(points, [0, 0, 50, 0, 50, 10, 0, 10])
})

test('find sorts and dedupes its pages', async () => {
  const { text, targets } = await open('edition-1')
  const found = (exact, pages) => find({ exact }, pages, text, { measure })
  const [final, held] = targets
  assert.deepEqual(
    await found(final.text, [3, 1]),
    await found(final.text, [1, 3]),
  )
  assert.equal((await found(held.text, [2, 2])).length, 1)
  assert.equal((await found('shows. Its', [2, 1])).length, 1)
})

test('a page with text of its own reads it, a NUL, then the words given for it, and a page with none reads them alone', async () => {
  const { document, text } = await open('values')
  const read = (page) => ({
    text: 'READ\n',
    runs: [
      {
        page,
        start: 0,
        str: 'READ',
        quad: [0, 0, 1, 0, 1, 1, 0, 1],
        font: 'sans-serif',
        confidence: 0.5,
      },
    ],
  })
  const words = { tool: 'a test', pages: { 1: read(1), 4: read(4) } }
  const withWords = pageTexts(document, words)
  const own = await text(1)
  const start = own.text.length + 1
  assert.deepEqual(await withWords(1), {
    text: `${own.text}\0READ\n`,
    runs: [...own.runs, { ...read(1).runs[0], start }],
  })
  assert.deepEqual(await withWords(4), read(4))
  assert.deepEqual(await withWords(2), await text(2))
  const across = { exact: `${fold(own.text).folded.at(-1)}READ` }
  assert.deepEqual(await find(across, [1], withWords, { measure }), [])
  assert.equal(
    (await find({ exact: 'READ' }, [1], withWords, { measure })).length,
    1,
  )
})

test('with no measure, Node throws rather than guess, even on a miss', async () => {
  const run = { page: 1, start: 0, str: 'ab', quad: [], font: 'any' }
  assert.throws(() => quadsBetween([run], 0, 1), ReferenceError)
  const text = async () => ({ text: 'ab\n', runs: [run] })
  for (const exact of ['ab', 'missing'])
    await assert.rejects(find({ exact }, [1], text), ReferenceError, exact)
})

test('occurrencesIn matches across case and accents, each occurrence after the last ends', () => {
  const chars = (text) => [...fold(text).folded]
  const occurrences = occurrencesIn()
  for (const [text, query, at] of [
    ['Le CAFÉ crème', 'cafe', [2]],
    ['crème', 'CREME', [0]],
    ['aaaa', 'aa', [0, 2]],
    ['abc', 'abd', []],
  ])
    assert.deepEqual(
      [...occurrences(chars(text), chars(query))],
      at,
      `${text} for ${query}`,
    )
})

test('occurrencesIn matches a number only where it stands whole', () => {
  const occurrences = occurrencesIn()
  for (const [text, query, at] of [
    ['37 and 37, and 37.', '37', [0, 5, 11]],
    ['2347, 0.37, 37.5, 1,37 and 3737', '37', []],
    ['(37) \u221237 +37', '37', [1, 5, 8]],
    ['1,234 and 11,234 and 1,2345', '1,234', [0]],
    ['12\n34 and 1234', '1234', [0, 7]],
    ['0.37 and 10.37.', '0.37', [0]],
    ['-37 and 2-37', '-37', [0]],
    ['a 37x', 'x', [3]],
    ['12\n34', '34', [2]],
    ['12-\n34', '1234', [0]],
    ['12-\n34', '34', [2]],
    ['37, 38 and 12 37', '37', [0, 10]],
    ['2347', 'A', []],
  ])
    assert.deepEqual(
      [
        ...occurrences(
          charsOf(text).chars,
          charsOf(query).chars,
          charsOf(text).breaks,
        ),
      ],
      at,
      `${text} for ${query}`,
    )
})

test('no module in evidence but the text layer folds, normalizes or collates text', () => {
  const evidence = join(
    import.meta.dirname,
    '../packages/library-ui/src/evidence',
  )
  const folding = readdirSync(evidence, {
    recursive: true,
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((path) => path !== join(evidence, 'pdf/text.ts'))
    .filter((path) =>
      /normalize\(|Collator|­|\\u00ad/i.test(readFileSync(path, 'utf8')),
    )
  assert.deepEqual(folding, [])
})
