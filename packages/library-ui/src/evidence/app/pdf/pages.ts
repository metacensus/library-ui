import type { PdfPageGeometry } from '../../pdf/geometry.js'
import { open, typed } from './document.js'
import type { PdfSource } from './index.js'

/**
 * The box of 1-based `page`, read from the document a reader holds open for
 * this source's sha256, else opened for this read and shared only with a
 * reader that opens it meanwhile.
 * `undefined` for a page the file lacks. Rejects with a PdfError, as the
 * reader's open does.
 */
export async function pdfPageGeometry(
  source: PdfSource,
  page: number,
): Promise<PdfPageGeometry | undefined> {
  const lease = open(source)
  try {
    const document = await lease.document
    if (!Number.isInteger(page) || page < 1 || page > document.numPages)
      return undefined
    const { view, rotate } = await document.getPage(page).catch((error) => {
      throw typed(error)
    })
    return { view: [...view], rotate }
  } finally {
    lease.release()
  }
}
