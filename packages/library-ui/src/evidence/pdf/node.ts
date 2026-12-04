import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

/** The directory of the one `pdfjs-dist`, whose fonts, cMaps and decoders a
 *  document reads. */
export const pdfjs = dirname(
  createRequire(import.meta.url).resolve('pdfjs-dist/package.json'),
)

/** The Liberation Sans `pdfjs` ships, in which its text layer and `locate`
 *  measure a `sans-serif` run. */
export const liberationSans = join(
  pdfjs,
  'standard_fonts/LiberationSans-Regular.ttf',
)

const { name, version } = JSON.parse(
  readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'),
) as { name: string; version: string }

/** This package, as a tool it names: `name@version`. */
export const library = `${name}@${version}`

/** `pdf` opened by pdf.js in Node, its bytes left as given. The caller
 *  destroys it. */
export async function open(pdf: Uint8Array) {
  // Loaded on a call, since pdf.js probes for a DOM as it loads.
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  return getDocument({
    // A plain Uint8Array: pdf.js rejects a Buffer, and a Buffer's slice is a view.
    data: new Uint8Array(pdf),
    standardFontDataUrl: join(pdfjs, 'standard_fonts/'),
    cMapUrl: join(pdfjs, 'cmaps/'),
    wasmUrl: join(pdfjs, 'wasm/'),
  })
}
