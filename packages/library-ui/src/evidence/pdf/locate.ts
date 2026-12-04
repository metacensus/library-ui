import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import fontkit from '@pdf-lib/fontkit'
import type { PdfAnchor, Quote } from './anchor.js'
import { open, pdfjs } from './node.js'
import {
  around,
  confidenceBetween,
  find,
  fold,
  pageTexts,
  quadsBetween,
  type Found,
  type Measure,
  type PageText,
  type Words,
} from './text.js'

/** Why nothing was located: no page holds it, or `pages` hold no text, so it
 *  may lie unread on one of them. */
export type Miss =
  { reason: 'missing' } | { reason: 'no-text'; pages: number[] }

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

// `share` is one over the count of occurrences tied best.
type Located = Omit<Found, 'agreement'> & { exact: string; share: number }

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
    const { agreement, ...found } = best
    const tied = rest.filter((other) => other.agreement === agreement)
    return { ...found, exact: quote.exact, share: 1 / (1 + tied.length) }
  }
}

const canonical = (folded: string) =>
  folded.replace(/,(?=\d{3}(?!\d))/g, '').replace('·', '.')

// A space groups digits only into threes after a number's first one to three.
const number =
  /(?:\d{1,3}(?:,\d{3})+|\d{1,3}(?:[ \u00a0\u2009\u202f]\d{3})+|\d+)(?:[.·]\d+)?(?!\d)/g

/** Each number printed in `text`, from its start to its end there. */
function numbers(
  text: string,
): { value: string; start: number; end: number }[] {
  const found = []
  for (const { 0: digits, index: at } of text.matchAll(number)) {
    const [sign = '', before = '', far = ''] = [1, 2, 3].map(
      (n) => text[at - n],
    )
    if (/[\p{L}\p{N}.·]/u.test(sign)) continue
    let minus = false
    if (sign === '\u2212') minus = !/\d/.test(before)
    else if (/[-\u2010-\u2015]/.test(sign)) {
      // A dash after a letter joins a name, as in `COVID-19`; after a number,
      // even across a space, it joins a range, as in `3 – 5`.
      if (/\p{L}/u.test(before)) continue
      minus = !/\d/.test(before) && !(before === ' ' && /\d/.test(far))
    }
    const start = minus ? at - 1 : at
    const value = canonical(fold(digits).folded)
    found.push({
      value: minus ? `-${value}` : value,
      start,
      end: at + digits.length,
    })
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
        if (value === wanted) {
          const confidence = confidenceBetween(runs, start, end)
          found.push({
            quads: quadsBetween(runs, start, end, measure),
            exact: printed.slice(start, end),
            ...around(printed, start, end),
            ...(confidence !== undefined && { confidence }),
          })
        }
    }
    if (found.length) return { ...found[0]!, share: 1 / found.length }
  }
}

/**
 * Where `what`, a quote or a number as printed, lies in `pdf`'s text, or in
 * the `words` OCR read on its pages with none, as an anchor `producer` placed
 * by `locate`, or why it was not found. When several occurrences rank best,
 * the anchor marks the first, with a confidence of one over their count, times
 * the least certainty of any OCR words it spans.
 */
export async function locate(
  pdf: Uint8Array,
  what: Quote | { value: string },
  { producer, words }: { producer: string; words?: Words },
): Promise<PdfAnchor | Miss> {
  const match = 'exact' in what ? quoted(what) : valued(what.value)
  const loading = await open(pdf)
  try {
    const document = await loading.promise
    const text = pageTexts(document, words)
    const pages = Array.from({ length: document.numPages }, (_, i) => i + 1)
    const found = await match(pages, text)
    if (!found) {
      const empty = []
      for (const page of pages)
        if (!fold((await text(page)).text).folded) empty.push(page)
      return empty.length
        ? { reason: 'no-text', pages: empty }
        : { reason: 'missing' }
    }
    const { quads, exact, prefix, suffix, share, confidence } = found
    return {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      type: 'Annotation',
      body: {
        producer,
        method: 'locate',
        tool: confidence === undefined ? `${name}@${version}` : words!.tool,
        time: new Date().toISOString(),
        confidence: share * (confidence ?? 1),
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
