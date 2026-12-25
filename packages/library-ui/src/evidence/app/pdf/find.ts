import type { PdfAnchor } from '../../pdf/anchor.js'
import {
  around,
  charsOf,
  occurrencesIn,
  pageTexts,
  quadsBetween,
  type PageText,
} from '../../pdf/text.js'
import { open } from './document.js'
import type { PdfSource } from './index.js'

// A page's text is folded once, however many queries read it.
const folds = new WeakMap<PageText, ReturnType<typeof charsOf>>()

/** Each page in turn, its matches for `query` and whether it holds text; it
 *  ends, yielding nothing more, once `signal` aborts. */
export async function* pagesMatching(
  text: (page: number) => Promise<PageText>,
  pages: number,
  sha256: string,
  query: string,
  signal?: AbortSignal,
): AsyncGenerator<{ page: number; matches: PdfAnchor[]; text: boolean }> {
  const wanted = charsOf(query).chars
  if (!wanted.length) return
  const occurrences = occurrencesIn()
  for (let page = 1; page <= pages; page++) {
    if (signal?.aborted) return
    const read = await text(page)
    if (signal?.aborted) return
    if (!folds.has(read)) folds.set(read, charsOf(read.text))
    const { chars, at, breaks } = folds.get(read)!
    const matches: PdfAnchor[] = []
    for (const i of occurrences(chars, wanted, breaks)) {
      const [start, end] = [at[i]![0], at[i + wanted.length - 1]![1]]
      const { prefix, suffix } = around(read.text, start, end)
      matches.push({
        '@context': 'http://www.w3.org/ns/anno.jsonld',
        type: 'Annotation',
        target: {
          source: { sha256 },
          selector: [
            {
              type: 'PdfQuadSelector',
              quads: quadsBetween(read.runs, start, end),
            },
            {
              type: 'TextQuoteSelector',
              exact: read.text.slice(start, end),
              ...(prefix && { prefix }),
              ...(suffix && { suffix }),
            },
          ],
        },
      })
    }
    yield { page, matches, text: chars.length > 0 }
  }
}

/**
 * Each page of `source` that matches `query`, in order, its matches as
 * anchors, the way PdfReader's find matches: across case, accents,
 * whitespace, line breaks and a hyphen ending a line. A document a reader
 * holds open is read, not opened again. Once `signal` aborts, it yields
 * nothing more.
 */
export async function* findInPdf(
  source: PdfSource,
  query: string,
  { signal }: { signal?: AbortSignal } = {},
): AsyncIterable<{ page: number; matches: PdfAnchor[] }> {
  const lease = open(source)
  try {
    const [document, sha256] = await Promise.all([lease.document, lease.sha256])
    const text = pageTexts(document)
    for await (const { page, matches } of pagesMatching(
      text,
      document.numPages,
      sha256,
      query,
      signal,
    ))
      if (matches.length) yield { page, matches }
  } finally {
    lease.release()
  }
}
