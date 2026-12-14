import type {
  PdfAnchor,
  PdfQuadSelector,
  Quad,
  Selector,
  TextQuoteSelector,
} from './anchor.js'

export const isQuads = (s: Selector): s is PdfQuadSelector =>
  s.type === 'PdfQuadSelector'

export const isQuote = (s: Selector): s is TextQuoteSelector =>
  s.type === 'TextQuoteSelector'

export const quadsOf = (anchor: PdfAnchor): Quad[] =>
  anchor.target.selector.flatMap((s) => (isQuads(s) ? s.quads : []))

/** pdf.js's page box in user space, [x0, y0, x1, y1], and its rotation (0,
 *  90, 180 or 270). A PDFPageProxy satisfies it. */
export type PdfPageGeometry = { view: number[]; rotate: number }

/** The rect is in PDF user space. */
export function quadFromRect([x0, y0, x1, y1]: Rect): number[] {
  return [x0, y0, x1, y0, x1, y1, x0, y1].map(round)
}

/** Fractions of the displayed page, origin top-left, and pdf.js's page. */
export function quadsFromFractions(
  rects: { x: number; y: number; w: number; h: number }[],
  { view, rotate }: PdfPageGeometry,
): number[][] {
  const [x0, y0, x1, y1] = view as Rect
  // The unrotated page's corners, clockwise from its top-left. Turning the
  // page 90° clockwise brings the corner before to the displayed top-left.
  const corners = [
    [x0, y1],
    [x1, y1],
    [x1, y0],
    [x0, y0],
  ] as const
  const corner = (i: number) => corners[(i + 4 - rotate / 90) % 4]!
  const [ox, oy] = corner(0)
  const [rx, ry] = corner(1)
  const [bx, by] = corner(3)
  const at = (u: number, v: number) => [
    ox + u * (rx - ox) + v * (bx - ox),
    oy + u * (ry - oy) + v * (by - oy),
  ]
  return rects.map(({ x, y, w, h }) =>
    [...at(x, y + h), ...at(x + w, y + h), ...at(x + w, y), ...at(x, y)].map(
      round,
    ),
  )
}

type Rect = [x0: number, y0: number, x1: number, y1: number]

export const round = (n: number) => Math.round(n * 100) / 100
