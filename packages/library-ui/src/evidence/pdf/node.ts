import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

/** The directory of the one `pdfjs-dist`, whose fonts, cMaps and decoders a
 *  document reads. */
export const pdfjs = dirname(
  createRequire(import.meta.url).resolve('pdfjs-dist/package.json'),
)

/** `pdf` opened by pdf.js in Node, its bytes left as given. The caller
 *  destroys it. */
export async function open(pdf: Uint8Array) {
  // Loaded on a call, since pdf.js probes for a DOM as it loads.
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  return getDocument({
    data: pdf.slice(),
    standardFontDataUrl: join(pdfjs, 'standard_fonts/'),
    cMapUrl: join(pdfjs, 'cmaps/'),
    wasmUrl: join(pdfjs, 'wasm/'),
  })
}
