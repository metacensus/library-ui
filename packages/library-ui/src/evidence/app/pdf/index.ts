import type { PdfAnchor } from '../../pdf/anchor.js'
import type { Landing } from '../../pdf/source.js'

export type { PdfAnchor } from '../../pdf/anchor.js'
export {
  quadFromRect,
  quadsFromFractions,
  type PdfPageGeometry,
} from '../../pdf/geometry.js'
export type { PdfSource } from '../../pdf/source.js'
export { configurePdf } from './assets.js'
export { AuditLayout } from './AuditLayout.js'
export { findInPdf } from './find.js'
export { pdfPageGeometry } from './pages.js'
export { PdfPage } from './PdfPage.js'
export { PdfReader } from './PdfReader.js'
export { ReadingLayout } from './ReadingLayout.js'
export {
  ReviewLayout,
  type ReviewAside,
  type ReviewLanding,
} from './ReviewLayout.js'

export type PdfMark = {
  id: string
  anchor: PdfAnchor
  /** The accessible name, e.g. "value 12.5, candidate 2". */
  label: string
  /** Default `fill`. */
  look?: 'fill' | 'outline' | 'dashed' | 'underline'
  /** Any CSS colour. Default `var(--mc-pdf-mark)`. */
  color?: string
  /** Up to 3 characters, at the start-top corner. */
  badge?: string
  /** A short word, at the end-top corner. */
  tag?: string
}

export type PdfTarget = { page: number } | { mark: string }

/** A point in PDF user space. */
export type PdfPoint = { page: number; x: number; y: number }

/** `anchor` is present when `reanchored`, for the caller to store: the mark's
 *  body, on the target found in this file. */
export type PdfResolution = {
  id: string
  status: Landing
  anchor?: PdfAnchor
}

export type PdfError = {
  kind: 'fetch' | 'invalid' | 'password' | 'assets'
  status?: number
  message: string
}
