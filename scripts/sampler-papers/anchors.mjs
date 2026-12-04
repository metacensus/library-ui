// A paper's marks as `PdfAnchor`s, from the boxes its layout placed: the
// generator put every word on its page, so it knows each phrase's quads, and
// no PDF is read back to find anything.
import { frame } from './vector.mjs'

const round = (n) => Math.round(n * 100) / 100
const context = 32

/** What a text run reads as: its OCR layer's words, or as drawn. */
const read = (item) => item.ocr ?? item.str

/**
 * The page's text as pdf.js reads it: runs near one baseline make a line, a
 * space between those that part, a line break between lines.
 */
function pageText(layout, page) {
  const runs = page.items.filter((item) => item.t === 'text')
  const starts = new Map()
  let text = ''
  runs.forEach((item, i) => {
    starts.set(item, text.length)
    text += read(item)
    const next = runs[i + 1]
    if (!next) return
    if (Math.abs(next.base - item.base) > 0.5 * item.size) text += '\n'
    else if (
      next.x - (item.x + layout.width(item.font, item.str, item.size)) >
      0.1 * item.size
    )
      text += ' '
  })
  return { text, starts }
}

/**
 * `specs` lists [key, 'phrase', id, first, count], [key, 'region', id] or
 * [key, 'block', id]; `map` takes a page point to where a scan put it.
 */
export function anchorsOf(layout, specs, sha256, map = (point) => point) {
  const texts = layout.pages.map((page) => pageText(layout, page))
  const quad = (page, corners) => ({
    page: page.index + 1,
    points: corners
      .map((point) => frame(page).to(map(point)))
      .flat()
      .map(round),
  })
  const region = ({ page, x0, y0, x1, y1 }) => [
    quad(layout.pages[page], [
      [x0, y1],
      [x1, y1],
      [x1, y0],
      [x0, y0],
    ]),
  ]

  const phrase = (id, first, count) => {
    const words = layout.words[id].slice(first, first + count)
    const quads = layout.lineBoxes(words).map(({ page, x0, x1, base, size }) =>
      quad(layout.pages[page], [
        [x0, base + 0.2 * size],
        [x1, base + 0.2 * size],
        [x1, base - 0.8 * size],
        [x0, base - 0.8 * size],
      ]),
    )
    const [head, tail] = [words[0], words.at(-1)]
    const [from, to] = [head, tail].map((w) => texts[w.page])
    const start = from.starts.get(head.item) + head.at
    const end = to.starts.get(tail.item) + tail.at + tail.text.length
    const exact = words
      .map(({ text, item, at }, i) => {
        const shown = read(item).slice(at, at + text.length)
        return i && words[i - 1].line !== words[i].line
          ? `\n${shown}`
          : (i ? ' ' : '') + shown
      })
      .join('')
    const quote = { type: 'TextQuoteSelector', exact }
    const prefix = from.text.slice(Math.max(0, start - context), start)
    const suffix = to.text.slice(end, end + context)
    if (prefix) quote.prefix = prefix
    if (suffix) quote.suffix = suffix
    return [{ type: 'PdfQuadSelector', quads }, quote]
  }

  const block = (id) => {
    const [first] = layout.words[id]
    const words = layout.words[id].filter(({ page }) => page === first.page)
    return region({
      page: first.page,
      x0: Math.min(...words.map((w) => w.x0)),
      x1: Math.max(...words.map((w) => w.x1)),
      y0: Math.min(...words.map((w) => w.base - 0.8 * w.size)),
      y1: Math.max(...words.map((w) => w.base + 0.2 * w.size)),
    })
  }

  return Object.fromEntries(
    specs.map(([key, kind, id, first, count]) => [
      key,
      {
        '@context': 'http://www.w3.org/ns/anno.jsonld',
        type: 'Annotation',
        target: {
          source: { sha256 },
          selector:
            kind === 'phrase'
              ? phrase(id, first, count)
              : [
                  {
                    type: 'PdfQuadSelector',
                    quads:
                      kind === 'block' ? block(id) : region(layout.regions[id]),
                  },
                ],
        },
      },
    ]),
  )
}
