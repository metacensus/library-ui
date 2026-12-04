import type { PdfAnchor } from '../../pdf/anchor.js'
import {
  around,
  fold,
  pageTexts,
  quadsBetween,
  type PageText,
} from '../../pdf/text.js'
import { open } from './document.js'
import type { PdfSource } from './index.js'

/** `text` `fold`ed, as characters, each with where in `text` it lies. */
function charsOf(text: string) {
  const { folded, spans } = fold(text)
  const chars: string[] = []
  const at: [number, number][] = []
  let i = 0
  for (const char of folded) {
    chars.push(char)
    at.push(spans[i]!)
    i += char.length
  }
  return { chars, at }
}

// A page's text is folded once, however many queries read it.
const folds = new WeakMap<PageText, ReturnType<typeof charsOf>>()

/** Where `query` starts in `chars`, each occurrence after the last ends,
 *  comparing characters without case or accents, as DataTable's filter does. */
function* occurrences(chars: string[], query: string[]) {
  const collator = new Intl.Collator(undefined, { sensitivity: 'base' })
  const known = new Map<string, boolean>()
  const same = (a: string, b: string) => {
    const pair = `${a}\0${b}`
    if (!known.has(pair)) known.set(pair, !collator.compare(a, b))
    return known.get(pair)!
  }
  for (let i = 0; i + query.length <= chars.length;) {
    let n = 0
    while (n < query.length && same(chars[i + n]!, query[n]!)) n++
    if (n < query.length) i++
    else {
      yield i
      i += n
    }
  }
}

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
  for (let page = 1; page <= pages; page++) {
    if (signal?.aborted) return
    const read = await text(page)
    if (signal?.aborted) return
    if (!folds.has(read)) folds.set(read, charsOf(read.text))
    const { chars, at } = folds.get(read)!
    const matches: PdfAnchor[] = []
    for (const i of occurrences(chars, wanted)) {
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
