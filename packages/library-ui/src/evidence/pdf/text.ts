import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import type { TextItem, TextStyle } from 'pdfjs-dist/types/src/display/api'
import type { Quad, Quote } from './anchor.js'
import { round } from './geometry.js'
import type { PageText, Run, Words } from './words.js'

export type { PageText, Run, Words } from './words.js'

async function pageText(page: PDFPageProxy): Promise<PageText> {
  const { items, styles } = await page.getTextContent()
  let text = ''
  const runs: Run[] = []
  for (const item of items) {
    if (!('str' in item)) continue
    const style = styles[item.fontName]!
    runs.push({
      page: page.pageNumber,
      start: text.length,
      str: item.str,
      quad: quadOf(item, style),
      font: style.fontFamily,
    })
    text += item.str + (item.hasEOL ? '\n' : '')
  }
  return { text, runs }
}

/** `own`, then a NUL and `read` after it, so no match spans the two. */
function beside(own: PageText, read: PageText): PageText {
  const start = own.text.length + 1
  return {
    text: `${own.text}\0${read.text}`,
    runs: [
      ...own.runs,
      ...read.runs.map((run) => ({ ...run, start: run.start + start })),
    ],
  }
}

/** `document`'s page texts, each read once. A page with `words` reads its own
 *  text, then its words; one whose own text folds to nothing, its words alone. */
export function pageTexts(
  document: PDFDocumentProxy,
  words?: Words,
): (page: number) => Promise<PageText> {
  const texts = new Map<number, Promise<PageText>>()
  return (page) => {
    if (!texts.has(page))
      texts.set(
        page,
        document
          .getPage(page)
          .then(pageText)
          .then((own) => {
            const read = words?.pages[page]
            if (!read) return own
            return hasText(own) ? beside(own, read) : read
          }),
      )
    return texts.get(page)!
  }
}

function quadOf({ transform, width }: TextItem, style: TextStyle): number[] {
  const [a, b, c, d, e, f] = transform
  // pdf.js's text layer takes 0.8 when a font gives no ascent.
  const ascent = style.ascent || 0.8
  const descent = style.descent || ascent - 1
  const [ax, ay] = [a, b].map((v) => (v * width) / Math.hypot(a, b))
  const [x1, y1] = [e + c * descent, f + d * descent]
  const [x4, y4] = [e + c * ascent, f + d * ascent]
  return [x1, y1, x1 + ax, y1 + ay, x4 + ax, y4 + ay, x4, y4]
}

/** The width of `text` set in the CSS family `font`, in any one unit. */
export type Measure = (text: string, font: string) => number

let context: OffscreenCanvasRenderingContext2D | undefined

/** The browser's measure: `OffscreenCanvas` is absent elsewhere, so there a
 *  caller passes its own. */
const canvas: Measure = (text, font) => {
  context ??= new OffscreenCanvas(0, 0).getContext('2d')!
  context.font = `100px ${font}`
  return context.measureText(text).width
}

/** The quad of `run.str` from `from` to `to`, placed as the text layer's
 *  glyphs are: by measuring in `run.font`, scaled to the run's width. */
function slice(run: Run, from: number, to: number, measure: Measure) {
  const width = (s: string) => measure(s, run.font)
  const whole = width(run.str)
  const [s, e] = [from, to].map((i) =>
    whole ? width(run.str.slice(0, i)) / whole : i / run.str.length,
  ) as [number, number]
  const q = run.quad
  const at = (p: number, r: number, t: number) => [
    q[p]! + t * (q[r]! - q[p]!),
    q[p + 1]! + t * (q[r + 1]! - q[p + 1]!),
  ]
  return [...at(0, 2, s), ...at(0, 2, e), ...at(6, 4, e), ...at(6, 4, s)].map(
    round,
  )
}

/** A quad per run, of its part from `start` to `end` in the text it lies in. */
export const quadsBetween = (
  runs: Run[],
  start: number,
  end: number,
  measure = canvas,
): Quad[] =>
  runs.flatMap((run) => {
    const from = Math.max(0, start - run.start)
    const to = Math.min(run.str.length, end - run.start)
    return to > from
      ? [{ page: run.page, points: slice(run, from, to, measure) }]
      : []
  })

const graphemes = new Intl.Segmenter()
const lineEnd = /[^\S\n]*(?:\n|$)/y

/**
 * `text` as quotes are matched: NFKC, curly quotes and dashes folded, and
 * hyphens ending a line or the text, soft hyphens and whitespace removed.
 * `spans[i]` is where in `text` the character that became `folded[i]` lies.
 */
export function fold(text: string): {
  folded: string
  spans: [start: number, end: number][]
} {
  let folded = ''
  const spans: [number, number][] = []
  for (const { segment, index } of graphemes.segment(text)) {
    const end = index + segment.length
    lineEnd.lastIndex = end
    const kept = segment
      .normalize('NFKC')
      .replace(/[\u2018-\u201b]/g, "'")
      .replace(/[\u201c-\u201f]/g, '"')
      .replace(/[\u2010-\u2015\u2212]/g, '-')
      .replace(/[\s\u00ad]/g, '')
      .replace(/^-$/, (hyphen) => (lineEnd.test(text) ? '' : hyphen))
    folded += kept
    for (let i = 0; i < kept.length; i++) spans.push([index, end])
  }
  return { folded, spans }
}

/** `text` `fold`ed, as characters, each with where in `text` it lies, and
 *  whether whitespace lay in `text` between it and the character before. */
export function charsOf(text: string) {
  const { folded, spans } = fold(text)
  const chars: string[] = []
  const at: [number, number][] = []
  const breaks: boolean[] = []
  let i = 0
  for (const char of folded) {
    const span = spans[i]!
    breaks.push(!!at.length && /\s/.test(text.slice(at.at(-1)![1], span[0])))
    chars.push(char)
    at.push(span)
    i += char.length
  }
  return { chars, at, breaks }
}

const number = /^[+-]?[\d.,]*\d[\d.,]*$/
const digit = (char?: string) => char !== undefined && /\d/.test(char)
const separator = (char?: string) => char === '.' || char === ','

/**
 * Where each occurrence of `query` starts in `chars`, as `charsOf` leaves
 * them, matching without case or accents, as DataTable's filter does and in
 * English: a match ends where the next may begin. A `query` that is a number,
 * digits with an optional sign, decimal point or thousands separators,
 * matches only where no digit, or separator before a digit, continues it on
 * either side without whitespace between, `breaks` saying where that lies.
 * The collator is built once per call, so a caller reading many pages calls
 * it once.
 */
export function occurrencesIn() {
  const collator = new Intl.Collator('en', { sensitivity: 'base' })
  const same = (a: string, b: string) => a === b || !collator.compare(a, b)
  return function* (chars: string[], query: string[], breaks: boolean[] = []) {
    const whole = number.test(query.join(''))
    const before = (i: number) =>
      !breaks[i] &&
      (digit(chars[i - 1]) ||
        (separator(chars[i - 1]) && !breaks[i - 1] && digit(chars[i - 2])))
    const after = (end: number) =>
      !breaks[end] &&
      (digit(chars[end]) ||
        (separator(chars[end]) && !breaks[end + 1] && digit(chars[end + 1])))
    for (let i = 0; i + query.length <= chars.length;) {
      let n = 0
      while (n < query.length && same(chars[i + n]!, query[n]!)) n++
      if (n < query.length || (whole && (before(i) || after(i + n)))) i++
      else {
        yield i
        i += n
      }
    }
  }
}

/** Whether `page` holds any text once folded. */
export const hasText = (page: PageText) => !!fold(page.text).folded

async function join(
  pages: number[],
  text: (page: number) => Promise<PageText>,
): Promise<PageText> {
  let joined = ''
  const runs: Run[] = []
  for (const [i, page] of (await Promise.all(pages.map(text))).entries()) {
    // A NUL, in no quote, keeps a match off pages that are not adjacent.
    if (i && pages[i]! > pages[i - 1]! + 1) joined += '\0'
    const offset = joined.length
    runs.push(
      ...page.runs.map((run) => ({ ...run, start: run.start + offset })),
    )
    joined += `${page.text}\n`
  }
  return { text: joined, runs }
}

/** The least confidence of the runs from `start` to `end`, where OCR read
 *  any of them. */
export function confidenceBetween(
  runs: Run[],
  start: number,
  end: number,
): number | undefined {
  const read = runs.flatMap(({ start: at, str, confidence }) =>
    confidence !== undefined && at < end && start < at + str.length
      ? [confidence]
      : [],
  )
  return read.length ? Math.min(...read) : undefined
}

/** Up to 32 characters of `text` either side of `start` to `end`, the most a
 *  quote's `prefix` and `suffix` hold, stopping at a NUL. */
export function around(text: string, start: number, end: number) {
  const before = text.slice(Math.max(0, start - 32), start)
  const after = text.slice(end, end + 32)
  return {
    prefix: before.slice(before.lastIndexOf('\0') + 1),
    suffix: after.split('\0')[0]!,
  }
}

/** One occurrence of a quote: where it lies, the text either side of it, how
 *  many characters of the quote's own context agree with that text, and, where
 *  OCR read it, the least certainty of its words. */
export type Found = {
  quads: Quad[]
  prefix: string
  suffix: string
  agreement: number
  confidence?: number
}

type Nearness = { pages: number; distance: number }
const nearer = (a: Nearness, b: Nearness) =>
  a.pages - b.pages || a.distance - b.distance

/** How many of the first `length` characters agree, when at least half do. */
function agree(length: number, same: (n: number) => boolean): number {
  let n = 0
  while (n < length && same(n)) n++
  return 2 * n >= length ? n : 0
}

/**
 * Every occurrence of `quote` on `pages`, best first: most agreement with its
 * `prefix` and `suffix`, then nearest any of the `near` quads.
 */
export async function find(
  quote: Quote,
  pages: number[],
  text: (page: number) => Promise<PageText>,
  { near = [], measure }: { near?: Quad[]; measure?: Measure } = {},
): Promise<Found[]> {
  if (!measure && typeof OffscreenCanvas === 'undefined')
    throw new ReferenceError('Outside a browser, pass a Measure')
  measure ??= canvas
  const joined = await join(
    [...new Set(pages)].sort((a, b) => a - b),
    text,
  )
  const { folded, spans } = fold(joined.text)
  const key = (s = '') => fold(s).folded
  const [exact, prefix, suffix] = [
    key(quote.exact),
    key(quote.prefix),
    key(quote.suffix),
  ]
  if (!exact) return []
  const runAt = (at: number) =>
    joined.runs.find((run) => at < run.start + run.str.length)!
  const nearness = (at: number): Nearness => {
    if (!near.length) return { pages: 0, distance: 0 }
    const run = runAt(at)
    const offset = at - run.start
    const [x, y] = slice(run, offset, offset, measure) as [number, number]
    const [nearest] = near
      .map(({ page, points: [ox, oy] }) => ({
        pages: Math.abs(run.page - page),
        distance: Math.hypot(x - ox!, y - oy!),
      }))
      .sort(nearer)
    return nearest!
  }
  const found = []
  for (
    let i = folded.indexOf(exact);
    i >= 0;
    i = folded.indexOf(exact, i + 1)
  ) {
    const after = i + exact.length
    found.push({
      i,
      agreement:
        agree(prefix.length, (n) => prefix.at(-1 - n) === folded[i - 1 - n]) +
        agree(suffix.length, (n) => suffix[n] === folded[after + n]),
      ...nearness(spans[i]![0]),
    })
  }
  return found
    .sort((a, b) => b.agreement - a.agreement || nearer(a, b))
    .map(({ i, agreement }) => {
      const [start, end] = [spans[i]![0], spans[i + exact.length - 1]![1]]
      const confidence = confidenceBetween(joined.runs, start, end)
      return {
        quads: quadsBetween(joined.runs, start, end, measure),
        ...around(joined.text, start, end),
        agreement,
        ...(confidence !== undefined && { confidence }),
      }
    })
}

/** `find`'s best occurrence on the `near` quads' pages, else one page either
 *  side. */
export async function reanchor(
  quote: Quote,
  near: Quad[],
  pageCount: number,
  text: (page: number) => Promise<PageText>,
  measure?: Measure,
): Promise<Quad[] | undefined> {
  for (const reach of [0, 1]) {
    const pages = near
      .flatMap(({ page }) => [page - reach, page, page + reach])
      .filter((page) => page >= 1 && page <= pageCount)
    const [best] = await find(quote, pages, text, { near, measure })
    if (best) return best.quads
  }
}
