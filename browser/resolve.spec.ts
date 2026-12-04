import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type {
  Quad,
  Quote,
} from '../packages/library-ui/src/evidence/pdf/anchor.js'
import {
  isQuote,
  quadsOf,
} from '../packages/library-ui/src/evidence/app/pdf/geometry.js'
import type {
  PdfAnchor,
  PdfMark,
  PdfResolution,
} from '@metacensus/library-ui/pdf'
import { corpus, quadsOff, quarterEm, sha256, valid } from './targets.js'

type Target = Quad & { text: string }

declare global {
  interface Window {
    resolved?: PdfResolution[]
    asked?: number[]
  }
}

function file(name: string) {
  const bytes = readFileSync(join(corpus, `${name}.pdf`))
  const json = readFileSync(join(corpus, `${name}.json`), 'utf8')
  return {
    url: `/corpus/${name}.pdf`,
    sha256: sha256(bytes),
    targets: (JSON.parse(json) as { targets: Target[] }).targets,
  }
}

const anchor = (sha256: string, quads: Quad[], quote: Quote): PdfAnchor => ({
  '@context': 'http://www.w3.org/ns/anno.jsonld',
  type: 'Annotation',
  target: {
    source: { sha256 },
    selector: [
      { type: 'PdfQuadSelector', quads },
      { type: 'TextQuoteSelector', ...quote },
    ],
  },
})

const quoted = (sha256: string, { text, ...at }: Target, context = {}) =>
  anchor(sha256, [at], { exact: text, ...context })

const edition = (n: number) => file(`edition-${n}`)

const marks = (...anchors: PdfAnchor[]): PdfMark[] =>
  anchors.map((anchor, i) => ({ id: `m${i}`, label: `mark ${i}`, anchor }))

let mounts = 0

/** Mounts page `at` of edition 2, or of `source`, with `marks`, and returns
 *  how they resolved. */
async function resolveOn(
  page: Page,
  marks: PdfMark[],
  at = 1,
  { url, sha256 } = edition(2),
) {
  await page.evaluate(
    ({ url, sha256, marks, at, key }) => {
      const { pdf, h, mount } = window.harness
      pdf.configurePdf({ assets: '/pdf-assets/' })
      window.resolved = undefined
      mount(
        h(pdf.PdfPage, {
          key,
          source: { url, sha256 },
          page: at,
          marks,
          onResolve: (resolutions) => (window.resolved = resolutions),
        }),
      )
    },
    { url, sha256, marks, at, key: ++mounts },
  )
  const resolved = await page.waitForFunction(() => window.resolved)
  return (await resolved.jsonValue()) as PdfResolution[]
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('each target of edition 1 is reanchored on edition 2, within a quarter em of its truth', async ({
  page,
}) => {
  const [first, second] = [edition(1), edition(2)]
  const resolved = await resolveOn(
    page,
    marks(...first.targets.map((t) => quoted(first.sha256, t))),
    second.targets[0]!.page,
  )

  second.targets.forEach(({ text, ...truth }, i) => {
    const r = resolved[i]!
    expect.soft(r.status, text).toBe('reanchored')
    if (r.status !== 'reanchored') return
    const quads = quadsOf(r.anchor!)
    expect
      .soft(new Set(quads.map((q) => q.page)), text)
      .toEqual(new Set([truth.page]))
    expect.soft(quadsOff(quads, [truth]), text).toBeLessThanOrEqual(quarterEm)
  })
  await expect(page.locator('.mc-pdf-mark')).toHaveCount(1)
  await expect(page.locator('[data-mark="m0"]')).toHaveCount(1)
})

test('a reanchored anchor is valid, keeps its body and quote, drops a selector the reader does not know, names the new file, and resolves exact there', async ({
  page,
}) => {
  const [first, second] = [edition(1), edition(2)]
  const body = {
    producer: 'a reader',
    method: 'select' as const,
    time: '2026-12-03T12:00:00Z',
  }
  const stored = first.targets.map((t): PdfAnchor => {
    const { target } = quoted(first.sha256, t)
    const fragment = { type: 'FragmentSelector', value: `page=${t.page}` }
    return {
      ...quoted(first.sha256, t),
      body,
      target: { ...target, selector: [...target.selector, fragment] },
    }
  })
  const resolved = await resolveOn(page, marks(...stored))
  for (const [i, { anchor }] of resolved.entries()) {
    expect(valid(anchor), JSON.stringify(valid.errors)).toBe(true)
    expect(anchor!.body).toEqual(body)
    expect(anchor!.target.selector.find(isQuote)).toEqual(
      stored[i]!.target.selector.find(isQuote),
    )
    expect(anchor!.target.selector.map((s) => s.type)).toEqual([
      'PdfQuadSelector',
      'TextQuoteSelector',
    ])
    expect(anchor!.target.source.sha256).toBe(second.sha256)
  }

  const again = await resolveOn(page, marks(...resolved.map((r) => r.anchor!)))
  expect(again.map((r) => r.status)).toEqual(resolved.map(() => 'exact'))
})

test('a quote said twice on a page resolves by its prefix and suffix, else nearest its old quads', async ({
  page,
}) => {
  const [first, second] = [edition(1), edition(2)]
  const said = first.targets[2]!
  const red = [second.targets[2]!]
  const resolve = async (anchor: PdfAnchor) => {
    const [r] = await resolveOn(page, marks(anchor))
    expect(r!.status).toBe('reanchored')
    return quadsOf(r!.anchor!)
  }

  const listed = await resolve(
    quoted(first.sha256, said, { prefix: 'list ', suffix: ' again.' }),
  )
  expect(quadsOff(listed, red)).toBeGreaterThan(4 * quarterEm)
  const quote = { exact: said.text }
  expect(
    quadsOff(
      await resolve(
        anchor(first.sha256, listed, {
          ...quote,
          prefix: 'See ',
          suffix: ' for the',
        }),
      ),
      red,
    ),
  ).toBeLessThanOrEqual(quarterEm)

  expect(await resolve(anchor(first.sha256, listed, quote))).toEqual(listed)
  expect(
    quadsOff(
      await resolve(quoted(first.sha256, said, { prefix: 'Fact ' })),
      red,
    ),
  ).toBeLessThanOrEqual(quarterEm)
  expect(
    quadsOff(await resolve(quoted(first.sha256, said)), red),
  ).toBeLessThanOrEqual(quarterEm)
})

test('a quote two pages from its anchored page, or nowhere, is an orphan and not drawn', async ({
  page,
}) => {
  const first = edition(1)
  const final = first.targets[0]!
  const resolved = await resolveOn(
    page,
    marks(
      quoted(first.sha256, final),
      quoted(first.sha256, { ...final, page: final.page + 3 }),
      quoted(first.sha256, { ...final, text: 'not in this file' }),
    ),
    edition(2).targets[0]!.page,
  )

  expect(resolved.map((r) => r.status)).toEqual([
    'reanchored',
    'orphan',
    'orphan',
  ])
  await expect(page.locator('.mc-pdf-mark')).toHaveCount(1)
  await expect(page.locator('[data-mark="m0"]')).toHaveCount(1)
})

test('a quote that ends in a line-end hyphen is found', async ({ page }) => {
  const first = edition(1)
  const [r] = await resolveOn(
    page,
    marks(quoted(first.sha256, { ...first.targets[3]!, text: 'Every high-' })),
  )
  expect(r!.status).toBe('reanchored')
})

test('only the anchored pages and their neighbours are read, however far apart', async ({
  page,
}) => {
  const thousand = file('thousand-pages')
  await page.evaluate(async (source) => {
    const { documents, pdf } = window.harness
    pdf.configurePdf({ assets: '/pdf-assets/' })
    const document = await documents.open(source).document
    const getPage = document.getPage.bind(document)
    window.asked = []
    document.getPage = (n) => (window.asked!.push(n), getPage(n))
  }, thousand)
  const { points } = thousand.targets.find(({ text }) => text === '900')!
  const quads = [3, 900].map((page) => ({ page, points }))
  const [r] = await resolveOn(
    page,
    marks(anchor('f'.repeat(64), quads, { exact: '900' })),
    1,
    thousand,
  )

  expect(r!.status).toBe('reanchored')
  expect(new Set(await page.evaluate(() => window.asked))).toEqual(
    new Set([1, 3, 900]),
  )
})
