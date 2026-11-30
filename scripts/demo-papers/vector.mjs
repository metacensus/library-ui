// Draws a layout's pages with pdf-lib, standard-14 fonts only: no font is
// embedded, so no subset tag, and the file carries no date, producer or id.
import {
  PDFDocument,
  StandardFonts,
  TextRenderingMode,
  beginText,
  closePath,
  concatTransformationMatrix,
  degrees,
  drawObject,
  endText,
  fill,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  setFillingGrayscaleColor,
  setFontAndSize,
  setLineWidth,
  setStrokingGrayscaleColor,
  setTextMatrix,
  setTextRenderingMode,
  setWordSpacing,
  showText,
  stroke,
} from 'pdf-lib'
import { FONTS } from './layout.mjs'

const STANDARD = {
  times: StandardFonts.TimesRoman,
  timesI: StandardFonts.TimesRomanItalic,
  timesB: StandardFonts.TimesRomanBold,
  helv: StandardFonts.Helvetica,
  helvB: StandardFonts.HelveticaBold,
  sym: StandardFonts.Symbol,
}

/** A document, its fonts by key, and `measure(font, text)` for a layout. */
export async function start({ title, author }) {
  const doc = await PDFDocument.create({ updateMetadata: false })
  doc.setTitle(title)
  doc.setAuthor(author)
  const fonts = {}
  for (const key of Object.keys(FONTS))
    fonts[key] = await doc.embedFont(STANDARD[key])
  // Each character alone: pdf-lib's widths add kerning pairs, which viewers
  // do not apply to a standard font's text.
  const widths = new Map()
  const measure = (key, text) => {
    let sum = 0
    for (const c of text) {
      const id = key + c
      if (!widths.has(id))
        widths.set(id, fonts[key].widthOfTextAtSize(c, 1000) / 1000)
      sum += widths.get(id)
    }
    return sum
  }
  return { doc, fonts, measure }
}

/** The page's user space from its displayed, y-down space, and the text matrix. */
export function frame({ h, rotate }) {
  return rotate === 90
    ? { to: ([x, y]) => [y, x], text: [0, 1, -1, 0] }
    : { to: ([x, y]) => [x, h - y], text: [1, 0, 0, 1] }
}

/** The media box of a displayed page of `w` by `h`, as unrotated. */
const mediaBox = ({ w, h, rotate }) => (rotate === 90 ? [h, w] : [w, h])

const path = (to, points, close) => [
  moveTo(...to(points[0])),
  ...points.slice(1).map((p) => lineTo(...to(p))),
  ...(close ? [closePath()] : []),
]

/** Adds `page`'s display list to `doc` as a page. */
export function drawPage(doc, fonts, page) {
  const added = doc.addPage(mediaBox(page))
  if (page.rotate) added.setRotation(degrees(page.rotate))
  const { to, text: matrix } = frame(page)
  const names = {}
  const ops = []
  let spacing = 0
  for (const item of page.items) {
    if (item.t === 'text') {
      const font = fonts[item.font]
      names[item.font] ??= added.node.newFontDictionary(item.font, font.ref)
      const [x, y] = to([item.x, item.base])
      ops.push(beginText(), setFontAndSize(names[item.font], item.size))
      if (item.tw !== spacing) ops.push(setWordSpacing((spacing = item.tw)))
      ops.push(
        setTextMatrix(...matrix, x, y),
        showText(font.encodeText(item.str)),
        endText(),
      )
    } else if (item.t === 'fill') {
      ops.push(
        setFillingGrayscaleColor(item.gray),
        ...path(to, item.points, true),
        fill(),
      )
    } else {
      ops.push(
        setStrokingGrayscaleColor(item.gray),
        setLineWidth(item.width),
        ...path(to, item.points, false),
        stroke(),
      )
    }
  }
  added.pushOperators(...ops)
  return added
}

/**
 * A page that is a scan: `gray`, 8-bit `width` by `height` pixels, over the
 * whole page, and `lines`, the invisible text an OCR step leaves, each
 * { text, matrix: [a, b, c, d, e, f] }, in Helvetica.
 */
export function scanPage(doc, fonts, { w, h }, scan, lines) {
  const added = doc.addPage([w, h])
  const image = doc.context.register(
    doc.context.flateStream(scan.gray, {
      Type: 'XObject',
      Subtype: 'Image',
      Width: scan.width,
      Height: scan.height,
      ColorSpace: 'DeviceGray',
      BitsPerComponent: 8,
    }),
  )
  added.pushOperators(
    pushGraphicsState(),
    concatTransformationMatrix(w, 0, 0, h, 0, 0),
    drawObject(added.node.newXObject('Scan', image)),
    popGraphicsState(),
  )
  if (!lines.length) return added
  const name = added.node.newFontDictionary('Ocr', fonts.helv.ref)
  added.pushOperators(
    beginText(),
    setTextRenderingMode(TextRenderingMode.Invisible),
    ...lines.flatMap(({ text, matrix, size }) => [
      setFontAndSize(name, size),
      setTextMatrix(...matrix),
      showText(fonts.helv.encodeText(text)),
    ]),
    endText(),
  )
  return added
}
