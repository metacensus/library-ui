import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import fontkit from '@pdf-lib/fontkit'
import type { PdfAnchor, Quad, Quote } from './anchor.js'
import {
  around,
  find,
  fold,
  pageTexts,
  quadsBetween,
  type Measure,
  type PageText,
} from './text.js'

/** Why nothing was located: no page holds it, or `pages` hold no text, so it
 *  may lie unread on one of them. */
export type Miss =
  { reason: 'missing' } | { reason: 'no-text'; pages: number[] }

const pdfjs = dirname(
  createRequire(import.meta.url).resolve('pdfjs-dist/package.json'),
)

// The text layer sets each run in a CSS family and stretches it to its width,
// so only relative widths matter. Liberation Sans has Arial's and Helvetica's,
// which `sans-serif` resolves to, and stands in for `serif` too.
const sans = fontkit.create(
  readFileSync(join(pdfjs, 'standard_fonts/LiberationSans-Regular.ttf')),
)
const measure: Measure = (text, font) =>
  font === 'monospace' ? text.length : sans.layout(text).advanceWidth

const { name, version } = JSON.parse(
  readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'),
) as { name: string; version: string }

/** The first of the occurrences that rank best, and one over their count. */
type Located = {
  quads: Quad[]
  exact: string
  prefix: string
  suffix: string
  confidence: number
}

type Match = (
  pages: number[],
  text: (page: number) => Promise<PageText>,
) => Promise<Located | undefined>

function quoted(quote: Quote): Match {
  if (!fold(quote.exact).folded)
    throw new RangeError('The quote folds to nothing')
  return async (pages, text) => {
    const [best, ...rest] = await find(quote, pages, text, { measure })
    if (!best) return
    const { quads, prefix, suffix, agreement } = best
    const tied = rest.filter((found) => found.agreement === agreement)
    const confidence = 1 / (1 + tied.length)
    return { quads, exact: quote.exact, prefix, suffix, confidence }
  }
}

/** A number in canonical form: no grouping, a point for its decimal mark. */
const canonical = (folded: string) =>
  folded.replace(/,(?=\d{3}(?!\d))/g, '').replace('·', '.')

const number = /-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:[.·]\d+)?/g

/** Each number printed in `text`, from its start to its end there. */
function numbers(
  text: string,
): { value: string; start: number; end: number }[] {
  const { folded, spans } = fold(text)
  const digit = (k: number) => /\d/.test(folded[k] ?? '')
  // Text fold removed, such as whitespace, lies before folded[k].
  const gap = (k: number) => k > 0 && spans[k - 1]![1] < spans[k]![0]
  // A gap may only group digits: it comes before exactly three of them, on
  // the same line.
  const grouping = (k: number) => {
    let j = k
    while (digit(j) && (j === k || !gap(j))) j++
    const between = text.slice(spans[k - 1]![1], spans[k]![0])
    return digit(k - 1) && j - k === 3 && !between.includes('\n')
  }
  const breaks = [0]
  for (let k = 1; k < folded.length; k++)
    if (gap(k) && !grouping(k)) breaks.push(k)
  breaks.push(folded.length)

  const found = []
  for (const [i, from] of breaks.slice(0, -1).entries()) {
    for (const m of folded.slice(from, breaks[i + 1]).matchAll(number)) {
      let s = from + m.index
      const e = s + m[0].length
      // A minus after a digit or letter is a dash, as in `3–5`.
      const before = text.slice(0, spans[s]![0]).trimEnd().at(-1) ?? ''
      if (folded[s] === '-' && /[\p{L}\p{N}]/u.test(before)) s++
      const [start, end] = [spans[s]![0], spans[e - 1]![1]]
      if (/[\p{L}\p{N}.·]/u.test(text[start - 1] ?? '')) continue
      if (/\p{N}/u.test(text[end] ?? '')) continue
      found.push({ value: canonical(folded.slice(s, e)), start, end })
    }
  }
  return found
}

function valued(value: string): Match {
  const wanted = canonical(fold(value).folded)
  if (!/^-?\d+(\.\d+)?$/.test(wanted))
    throw new RangeError(`Not a number: ${value}`)
  return async (pages, text) => {
    const found = []
    for (const page of pages) {
      const { text: printed, runs } = await text(page)
      for (const { value, start, end } of numbers(printed))
        if (value === wanted)
          found.push({
            quads: quadsBetween(runs, start, end, measure),
            exact: printed.slice(start, end),
            ...around(printed, start, end),
          })
    }
    if (found.length) return { ...found[0]!, confidence: 1 / found.length }
  }
}

/** A page whose text folds to nothing: a scan, until something reads it. */
const blank = ({ text }: PageText) => !fold(text).folded

/**
 * Where `what`, a quote or a number as printed, lies in `pdf`'s text, as an
 * anchor `producer` placed by `locate`, or why it was not found. When several
 * occurrences rank best, the anchor marks the first, with a confidence of one
 * over their count.
 */
export async function locate(
  pdf: Uint8Array,
  what: Quote | { value: string },
  { producer }: { producer: string },
): Promise<PdfAnchor | Miss> {
  const match = 'exact' in what ? quoted(what) : valued(what.value)
  // Loaded on a call, since pdf.js probes for a DOM as it loads.
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const loading = getDocument({
    data: pdf.slice(),
    standardFontDataUrl: join(pdfjs, 'standard_fonts/'),
    cMapUrl: join(pdfjs, 'cmaps/'),
  })
  try {
    const document = await loading.promise
    const text = pageTexts(document)
    const pages = Array.from({ length: document.numPages }, (_, i) => i + 1)
    const found = await match(pages, text)
    if (!found) {
      const empty = []
      for (const page of pages) if (blank(await text(page))) empty.push(page)
      return empty.length
        ? { reason: 'no-text', pages: empty }
        : { reason: 'missing' }
    }
    const { quads, exact, prefix, suffix, confidence } = found
    return {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      type: 'Annotation',
      body: {
        producer,
        method: 'locate',
        tool: `${name}@${version}`,
        time: new Date().toISOString(),
        confidence,
      },
      target: {
        source: { sha256: createHash('sha256').update(pdf).digest('hex') },
        selector: [
          { type: 'PdfQuadSelector', quads },
          {
            type: 'TextQuoteSelector',
            exact,
            ...(prefix && { prefix }),
            ...(suffix && { suffix }),
          },
        ],
      },
    }
  } finally {
    await loading.destroy()
  }
}
