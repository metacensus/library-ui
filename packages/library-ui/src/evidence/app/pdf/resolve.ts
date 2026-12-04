import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { PdfAnchor, Selector } from '../../pdf/anchor.js'
import { isQuads, isQuote, quadsOf } from '../../pdf/geometry.js'
import { pageTexts, reanchor } from '../../pdf/text.js'
import type { PdfMark, PdfResolution } from './index.js'

/**
 * Each mark on `document`: `exact` on the file its quads were measured on,
 * `reanchored` where its quote is found on its pages or one page either side,
 * else `orphan`.
 */
export async function resolve(
  marks: PdfMark[],
  document: PDFDocumentProxy,
  sha256: string,
): Promise<PdfResolution[]> {
  const text = pageTexts(document)
  return Promise.all(
    marks.map(async ({ id, anchor }): Promise<PdfResolution> => {
      if (anchor.target.source.sha256 === sha256) return { id, status: 'exact' }
      const quote = anchor.target.selector.find(isQuote)
      const quads =
        quote &&
        (await reanchor(quote, quadsOf(anchor), document.numPages, text))
      if (!quads) return { id, status: 'orphan' }
      const selector = anchor.target.selector.flatMap((s): Selector[] =>
        isQuads(s) ? [{ ...s, quads }] : isQuote(s) ? [s] : [],
      )
      return {
        id,
        status: 'reanchored',
        anchor: { ...anchor, target: { source: { sha256 }, selector } },
      }
    }),
  )
}

/** The anchor's quads on the 1-based `page`. */
export const quadsOn = (anchor: PdfAnchor, page: number): number[][] =>
  quadsOf(anchor)
    .filter((q) => q.page === page)
    .map((q) => q.points)
