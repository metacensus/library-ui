import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { PDFPageProxy } from 'pdfjs-dist'
import type { Worker } from 'tesseract.js'
import { round } from './geometry.js'
import { open } from './node.js'
import { hasText, pageTexts } from './text.js'
import type { PageText, Run, Words } from './words.js'

export { textLayer, type Refused } from './layer.js'
export { Words } from './words.js'

type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number]

/** A decoded image as pdf.js hands it over in Node, and where it is painted. */
type Image = {
  width: number
  height: number
  /** pdf.js's `ImageKind`: 1 bit, RGB or RGBA a pixel. */
  kind: 1 | 2 | 3
  data: Uint8Array | Uint8ClampedArray
  ctm: Matrix
}

async function images(page: PDFPageProxy): Promise<Image[]> {
  const { AnnotationMode, OPS, Util } =
    await import('pdfjs-dist/legacy/build/pdf.mjs')
  const times = (ctm: Matrix, m: Matrix) => Util.transform(ctm, m) as Matrix
  const object = (id: string) =>
    new Promise<Omit<Image, 'ctm'>>((resolve) =>
      (id.startsWith('g_') ? page.commonObjs : page.objs).get(id, resolve),
    )
  // An annotation's appearance is painted under a matrix this walk never sees.
  const { fnArray, argsArray } = await page.getOperatorList({
    annotationMode: AnnotationMode.DISABLE,
  })
  const saved: Matrix[] = []
  let ctm: Matrix = [1, 0, 0, 1, 0, 0]
  const found: Image[] = []
  for (const [i, op] of fnArray.entries()) {
    const args = argsArray[i] ?? []
    const [arg] = args
    if (op === OPS.save) saved.push(ctm)
    else if (op === OPS.restore) ctm = saved.pop() ?? ctm
    else if (op === OPS.transform) ctm = times(ctm, args)
    else if (op === OPS.paintFormXObjectBegin) {
      saved.push(ctm)
      if (arg) ctm = times(ctm, arg)
    } else if (op === OPS.paintFormXObjectEnd) ctm = saved.pop() ?? ctm
    else if (op === OPS.paintImageXObject)
      found.push({ ...(await object(arg)), ctm })
    else if (op === OPS.paintInlineImageXObject) found.push({ ...arg, ctm })
    else if (op === OPS.paintImageMaskXObject) {
      // A mask paints where its bit is 0, as a 1-bit image is black there.
      const mask = typeof arg.data === 'string' ? await object(arg.data) : arg
      found.push({ ...mask, kind: 1, ctm })
    }
  }
  return found
}

/** `image` as an 8-bit grey PGM, a format Tesseract reads natively. */
function pgm({ width, height, kind, data }: Image): Buffer {
  const grey = new Uint8Array(width * height)
  const row = (width + 7) >> 3
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const p = y * width + x
      if (kind === 1) {
        grey[p] = data[y * row + (x >> 3)]! & (0x80 >> (x & 7)) ? 255 : 0
        continue
      }
      const at = p * (kind === 2 ? 3 : 4)
      const luma =
        0.299 * data[at]! + 0.587 * data[at + 1]! + 0.114 * data[at + 2]!
      // Over white, as a page shows it.
      const alpha = kind === 3 ? data[at + 3]! / 255 : 1
      grey[p] = Math.round(255 - alpha * (255 - luma))
    }
  return Buffer.concat([Buffer.from(`P5\n${width} ${height}\n255\n`), grey])
}

type Box = { x0: number; y0: number; x1: number; y1: number }

/** A pixel box of `image` in user space, in the anchor's corner order. */
function quadOf({ width, height, ctm }: Image, { x0, y0, x1, y1 }: Box) {
  const [a, b, c, d, e, f] = ctm
  const at = (x: number, y: number) => {
    const [u, v] = [x / width, 1 - y / height]
    return [a * u + c * v + e, b * u + d * v + f]
  }
  return [...at(x0, y1), ...at(x1, y1), ...at(x1, y0), ...at(x0, y0)].map(round)
}

async function read(page: PDFPageProxy, worker: Worker): Promise<PageText> {
  let text = ''
  const runs: Run[] = []
  for (const image of await images(page)) {
    const { data } = await worker.recognize(pgm(image), {}, { blocks: true })
    for (const { paragraphs } of data.blocks ?? [])
      for (const { lines } of paragraphs)
        for (const { words } of lines) {
          const kept = words.filter((word) => word.text.trim())
          for (const [i, { text: str, bbox, confidence }] of kept.entries()) {
            runs.push({
              page: page.pageNumber,
              start: text.length,
              str,
              quad: quadOf(image, bbox),
              font: 'sans-serif',
              confidence: Math.round(confidence) / 100,
            })
            text += str + (i < kept.length - 1 ? ' ' : '\n')
          }
        }
  }
  return { text, runs }
}

const require = createRequire(import.meta.url)

async function engine() {
  try {
    const { createWorker, PSM } = (await import('tesseract.js')).default
    // The private paths ocr-worker.cjs loads, which tesseract.js 7.0 lays out.
    const tesseract = createRequire(require.resolve('tesseract.js'))
    tesseract.resolve('./worker-script/index.js')
    tesseract.resolve('tesseract.js-core/tesseract-core-simd-lstm.js')
    const data = dirname(require.resolve('@tesseract.js-data/eng/package.json'))
    const { version } = JSON.parse(
      readFileSync(require.resolve('tesseract.js/package.json'), 'utf8'),
    ) as { version: string }
    return { createWorker, PSM, data, version }
  } catch (cause) {
    throw new Error(
      'OCR needs the optional peers tesseract.js ~7.0.0 and @tesseract.js-data/eng ^1.0.0',
      { cause },
    )
  }
}

const model = '4.0.0_best_int'

/** The words OCR reads on each of `pages` of `pdf`, by default those with no
 *  text, and the engine that read them. */
export async function ocr(
  pdf: Uint8Array,
  { pages: named }: { pages?: number[] } = {},
): Promise<Words> {
  const { createWorker, PSM, data, version } = await engine()
  const worker = await createWorker('eng', 1, {
    workerPath: fileURLToPath(new URL('./ocr-worker.cjs', import.meta.url)),
    langPath: join(data, model),
    gzip: true,
    cacheMethod: 'none',
  })
  try {
    // Tesseract's API reads an image as one block unless told to find its layout.
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
      debug_file: '/dev/null',
    })
    const loading = await open(pdf)
    try {
      const document = await loading.promise
      const text = pageTexts(document)
      const pages: Words['pages'] = {}
      for (let page = 1; page <= document.numPages; page++) {
        if (named ? !named.includes(page) : hasText(await text(page))) continue
        const words = await read(await document.getPage(page), worker)
        if (words.runs.length) pages[page] = words
      }
      return { tool: `tesseract.js@${version} eng ${model}`, pages }
    } finally {
      await loading.destroy()
    }
  } finally {
    await worker.terminate()
  }
}
