import type {
  PdfAnchor,
  PdfQuadSelector,
  TextQuoteSelector,
} from './pdf/anchor.js'

// A static module imports no app module, so `./pdf`'s own `PdfSource` and
// `PdfResolution` are written out here as the shapes `Source.pdf` and
// `resolutionOf` take; a layout that passes the real ones type-checks them.
type PdfSource =
  | {
      url: string
      sha256: string
      headers?: () => HeadersInit | Promise<HeadersInit>
    }
  | { data: Uint8Array; sha256?: string }

/** A document, known by its bytes. */
export type Source = {
  sha256: string
  title: string
  /** The short in-text form: 'Example et al. 2026'. */
  cite: string
  /** Where a layout reads it; absent, no paper opens. */
  pdf?: PdfSource
}

/** How a place lands on the file in hand. */
export type Resolution = 'exact' | 'approximate' | 'page' | 'missing'

/** A part of a source: an anchor when one is known, else a page, else nothing. */
export type Place = {
  id: string
  /** Its Source's sha256. */
  source: string
  /** Its quote is the anchor's TextQuoteSelector. */
  anchor?: PdfAnchor
  /** When no anchor holds one. */
  page?: number
  /** Words sought and not anchored. */
  quote?: string
  /** What a region shows, where there is no quote. */
  describes?: string
  /** The app's word; the reader may lower it, never raise it. */
  resolution?: Resolution
}

/** Anything in the UI that points into a source: a claim, a value. */
export type Subject = {
  id: string
  /** The sentence, or the value: '1,284'. */
  text: string
  /** 'Cohort size'. */
  label?: string
}

export type Link = {
  subject: string
  place: string
  /** The app's word, 'supports': shown and never computed on. */
  relation?: string
}

export type Evidence = {
  sources: Source[]
  places: Place[]
  subjects: Subject[]
  links: Link[]
}

const RANK: Record<Resolution, number> = {
  exact: 3,
  approximate: 2,
  page: 1,
  missing: 0,
}

const lower = (a: Resolution, b: Resolution) => (RANK[a] <= RANK[b] ? a : b)

const quads = (place: Place) =>
  (
    place.anchor?.target.selector.filter(
      (selector): selector is PdfQuadSelector =>
        selector.type === 'PdfQuadSelector',
    ) ?? []
  ).flatMap((selector) => selector.quads)

/** The page a place is on: its own, else its anchor's first quad's. */
export const pageOf = (place: Place): number | undefined =>
  place.page ?? quads(place)[0]?.page

/** The anchor's quote with the words around it, when it holds one. */
export function quoteOf(place: Place) {
  const quote = place.anchor?.target.selector.find(
    (selector): selector is TextQuoteSelector =>
      selector.type === 'TextQuoteSelector',
  )
  return (
    quote && {
      exact: quote.exact,
      prefix: quote.prefix,
      suffix: quote.suffix,
    }
  )
}

function derived(place: Place): Resolution {
  const { anchor } = place
  if (anchor) {
    const confidence = anchor.body?.confidence ?? 1
    return anchor.target.source.sha256 === place.source && confidence >= 1
      ? 'exact'
      : 'approximate'
  }
  return place.page === undefined ? 'missing' : 'page'
}

/** How a place lands: the app's word when it gives one, else read from the
 *  anchor, its confidence and sha, and the page. `landed`, what a reader found
 *  in the file in hand, may lower it and never raises it. */
export function resolutionOf(
  place: Place,
  landed?: 'exact' | 'reanchored' | 'orphan',
): Resolution {
  const known = place.resolution ?? derived(place)
  if (landed === 'reanchored') return lower(known, 'approximate')
  if (landed === 'orphan')
    return lower(known, pageOf(place) === undefined ? 'missing' : 'page')
  return known
}
