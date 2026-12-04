import { readFileSync } from 'node:fs'
import fontkit from '@pdf-lib/fontkit'
import type { PDFContext, PDFDocument, PDFObject, PDFRef } from 'pdf-lib'
import { liberationSans, library, open } from './node.js'
import { ocr } from './ocr.js'
import { hasText, pageTexts } from './text.js'
import type { PageText, Words } from './words.js'

export type Refused =
  | { refused: 'marked'; mark: string }
  | { refused: 'text' }
  | { refused: 'unread'; pages: number[] }

const infoKey = 'MetaCensusTextLayer'

async function writer() {
  try {
    return await import('pdf-lib')
  } catch (cause) {
    throw new Error('A text layer needs the optional peer pdf-lib ^1.17.1', {
      cause,
    })
  }
}

const latin1 = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1')

function lastSection(pdf: Uint8Array) {
  const tail = latin1(pdf.subarray(-1024))
  const at = Number([...tail.matchAll(/startxref\s+(\d+)/g)].at(-1)?.[1])
  const section = latin1(pdf.subarray(at)).split(/startxref/)[0]!
  const stream = /^\s*\d+\s+\d+\s+obj\b[^]*?\/Type\s*\/XRef\b/.test(section)
  const size = section.match(/\/Size\s+(\d+)/)?.[1]
  if (!(stream || /^\s*xref\b/.test(section)) || !size)
    throw new Error('The last startxref points at no cross-reference section')
  return { at, stream, size: Number(size) }
}

const bytesOf = (part: {
  sizeInBytes(): number
  copyBytesInto(buffer: Uint8Array, offset: number): number
}) => {
  const bytes = new Uint8Array(part.sizeInBytes())
  part.copyBytesInto(bytes, 0)
  return bytes
}

const indirect = (ref: PDFRef, object: PDFObject) => [
  Buffer.from(`${ref.objectNumber} ${ref.generationNumber} obj\n`),
  bytesOf(object),
  Buffer.from('\nendobj\n'),
]

/**
 * `pdf` with the objects of `context` numbered from `last.size` up, and those
 * in `written`, appended as an incremental update whose cross-reference
 * section takes the form of `last`, so every byte of `pdf` stays as given.
 */
async function update(
  pdf: Uint8Array,
  context: PDFContext,
  written: Set<PDFRef>,
  last: ReturnType<typeof lastSection>,
): Promise<Uint8Array> {
  const { PDFCrossRefSection, PDFCrossRefStream, PDFTrailer, PDFTrailerDict } =
    await writer()
  const chunks: Uint8Array[] = [Buffer.from('\n')]
  let offset = pdf.length + 1
  const offsets: [PDFRef, number][] = []
  const append = (ref: PDFRef, object: PDFObject) => {
    offsets.push([ref, offset])
    for (const chunk of indirect(ref, object)) {
      chunks.push(chunk)
      offset += chunk.length
    }
  }
  for (const [ref, object] of context.enumerateIndirectObjects())
    if (ref.objectNumber >= last.size || written.has(ref)) append(ref, object)
  const xrefAt = offset
  const { Root, Info, ID } = context.trailerInfo
  const trailer = (size: number) =>
    context.obj({ Size: size, Root, Info, ID, Prev: last.at })
  if (last.stream) {
    const ref = context.nextRef()
    const xref = PDFCrossRefStream.of(trailer(ref.objectNumber + 1), [])
    for (const [at, where] of [...offsets, [ref, xrefAt] as const])
      xref.addUncompressedEntry(at, where)
    append(ref, xref)
  } else {
    const xref = PDFCrossRefSection.createEmpty()
    for (const [ref, where] of offsets) xref.addEntry(ref, where)
    const dict = PDFTrailerDict.of(trailer(context.largestObjectNumber + 1))
    for (const part of [xref, dict])
      chunks.push(bytesOf(part), Buffer.from('\n'))
  }
  const end = bytesOf(PDFTrailer.forLastCrossRefSectionOffset(xrefAt))
  return new Uint8Array(Buffer.concat([pdf, ...chunks, end]))
}

const number = (n: number) => String(Math.round(n * 1e5) / 1e5)

/**
 * Each word's text matrix maps the font's advance and its ascent to descent
 * onto the word's quad, so pdf.js reads back the quad OCR gave. Each word is
 * a marked-content span of its own, at which pdf.js ends a text item. A
 * character the font has no glyph for is left out.
 */
async function lay(doc: PDFDocument, pages: Record<number, PageText>) {
  const { PDFArray, PDFDict, PDFName } = await writer()
  const { context } = doc
  const ttf = readFileSync(liberationSans)
  const sans = fontkit.create(ttf)
  const height = (sans.ascent - sans.descent) / sans.unitsPerEm
  const descent = sans.descent / sans.unitsPerEm
  const drawable = (str: string) =>
    [...str]
      .filter((c) => sans.hasGlyphForCodePoint(c.codePointAt(0)!))
      .join('')
  doc.registerFontkit(fontkit)
  const font = await doc.embedFont(ttf, { subset: true })
  // The original's graphics state is closed off before the layer opens.
  const save = context.register(context.stream('q'))
  const leaves = doc.getPages()
  const touched = new Set<PDFRef>()
  for (const [page, { runs }] of Object.entries(pages)) {
    const { node, ref } = leaves[Number(page) - 1]!
    const resources = node.Resources()?.clone() ?? context.obj({})
    const fonts =
      resources.lookupMaybe(PDFName.Font, PDFDict)?.clone() ?? context.obj({})
    let n = 0
    while (fonts.has(PDFName.of(`OCR${n}`))) n++
    const name = `OCR${n}`
    fonts.set(PDFName.of(name), font.ref)
    resources.set(PDFName.Font, fonts)
    let text = `\nQ q BT 3 Tr /${name} 1 Tf\n`
    for (const { str: read, quad } of runs) {
      const str = drawable(read)
      const width = font.widthOfTextAtSize(str, 1)
      if (!width) continue
      const at = (i: number) => [quad[i]!, quad[i + 1]!] as const
      const [x0, y0] = at(0) // start-bottom
      const [x1, y1] = at(2) // end-bottom
      const [x3, y3] = at(6) // start-top
      const [ux, uy] = [(x3 - x0) / height, (y3 - y0) / height]
      const matrix = [
        (x1 - x0) / width,
        (y1 - y0) / width,
        ux,
        uy,
        x0 - ux * descent,
        y0 - uy * descent,
      ]
      text += `/Span BMC ${matrix.map(number).join(' ')} Tm ${font.encodeText(str)} Tj EMC\n`
    }
    text += 'ET Q'
    const layer = context.register(context.flateStream(text))
    const contents = node.get(PDFName.Contents)
    const original = context.lookup(contents)
    const streams =
      original instanceof PDFArray
        ? original.asArray()
        : contents
          ? [contents]
          : []
    node.set(PDFName.Contents, context.obj([save, ...streams, layer]))
    node.set(PDFName.Resources, resources)
    touched.add(ref)
  }
  await font.embed()
  return touched
}

/** `pdf` with `words` laid on their pages; the update stamps `tool` and its
 *  time. `textLayer` reads the words, and refuses first. */
export async function writeLayer(pdf: Uint8Array, words: Words) {
  const { PDFDict, PDFDocument, PDFHexString, PDFName, PDFRef, PDFString } =
    await writer()
  const doc = await PDFDocument.load(pdf, { updateMetadata: false })
  const { context } = doc
  const last = lastSection(pdf)
  // New objects are numbered past every one `pdf` holds, its object and
  // cross-reference streams among them, which pdf-lib does not count.
  context.largestObjectNumber = Math.max(
    context.largestObjectNumber,
    last.size - 1,
  )
  const written = await lay(doc, words.pages)
  const tool = `${library}; ${words.tool}`
  const at = context.trailerInfo.Info
  const info = context.lookupMaybe(at, PDFDict)
  const stamped = info?.clone() ?? context.obj({})
  const time = PDFString.fromDate(new Date())
  stamped.set(PDFName.of(infoKey), PDFHexString.fromText(tool))
  stamped.set(PDFName.of(`${infoKey}Date`), time)
  stamped.set(PDFName.of('ModDate'), time)
  if (at instanceof PDFRef && info) {
    context.assign(at, stamped)
    written.add(at)
  } else context.trailerInfo.Info = context.register(stamped)
  const pages = Object.keys(words.pages).map(Number)
  return { bytes: await update(pdf, context, written, last), pages, tool }
}

/**
 * A copy of `pdf` in which each page read, by default each with no text and
 * otherwise each of `pages`, carries the words `ocr` reads on it as an
 * invisible text layer; the update stamps `tool` and its time.
 */
export async function textLayer(
  pdf: Uint8Array,
  { pages: named }: { pages?: number[] } = {},
): Promise<{ bytes: Uint8Array; pages: number[]; tool: string } | Refused> {
  const { PDFDict, PDFDocument, PDFHexString, PDFName, PDFString } =
    await writer()
  const doc = await PDFDocument.load(pdf, { updateMetadata: false })
  const count = doc.getPageCount()
  const page = (n: number) => Number.isInteger(n) && n >= 1 && n <= count
  if (named && !(named.length && named.every(page)))
    throw new RangeError(`pages are each from 1 to ${count}: [${named}]`)
  const info = doc.context.lookupMaybe(doc.context.trailerInfo.Info, PDFDict)
  const mark = info?.lookup(PDFName.of(infoKey))
  if (mark instanceof PDFString || mark instanceof PDFHexString)
    return { refused: 'marked', mark: mark.decodeText() }

  let read = named
  if (!read) {
    const loading = await open(pdf)
    try {
      const document = await loading.promise
      const text = pageTexts(document)
      read = []
      for (let n = 1; n <= document.numPages; n++)
        if (!hasText(await text(n))) read.push(n)
    } finally {
      await loading.destroy()
    }
  }
  if (!read.length) return { refused: 'text' }
  const words = await ocr(pdf, { pages: read })
  if (!Object.keys(words.pages).length)
    return { refused: 'unread', pages: read }
  return writeLayer(pdf, words)
}
