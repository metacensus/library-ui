// A page layout engine. Pages are y-down, in points, as displayed; a page's
// display list holds text runs, filled polygons and stroked polylines, and the
// layout keeps the box of every word and region it places.
/** Pdf-lib's standard-14 fonts by the key a display list uses. */
export const FONTS = {
  times: 'Times-Roman',
  timesI: 'Times-Italic',
  timesB: 'Times-Bold',
  helv: 'Helvetica',
  helvB: 'Helvetica-Bold',
  sym: 'Symbol',
}

export class Layout {
  /** `measure(font, text)` is the width of `text` at size 1, kerning aside. */
  constructor(measure) {
    this.measure = measure
    this.pages = []
    /** id -> [{ text, item, at, page, line, x0, x1, base, size }] */
    this.words = {}
    /** id -> { page, x0, y0, x1, y1 } */
    this.regions = {}
    this.lines = 0
  }

  addPage(w, h, rotate = 0) {
    const page = { index: this.pages.length, w, h, rotate, items: [] }
    this.pages.push(page)
    return page
  }

  width(font, text, size) {
    return this.measure(font, text) * size
  }

  text(page, font, size, x, base, str, tw = 0) {
    const item = { t: 'text', font, size, x, base, str, tw }
    page.items.push(item)
    return item
  }

  fill(page, points, gray = 0) {
    page.items.push({ t: 'fill', points, gray })
  }

  stroke(page, points, width = 0.5, gray = 0) {
    page.items.push({ t: 'stroke', points, width, gray })
  }

  rect(page, x0, y0, x1, y1, gray = 0) {
    this.fill(
      page,
      [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ],
      gray,
    )
  }

  box(page, x0, y0, x1, y1, width = 0.6) {
    this.stroke(
      page,
      [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
        [x0, y0],
      ],
      width,
    )
  }

  /** A line from (x0, y0) to (x1, y1) with an arrowhead at its end. */
  arrow(page, [x0, y0], [x1, y1], width = 0.8) {
    const length = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0))
    const [ux, uy] = [(x1 - x0) / length, (y1 - y0) / length]
    this.stroke(
      page,
      [
        [x0, y0],
        [x1 - 4 * ux, y1 - 4 * uy],
      ],
      width,
    )
    this.fill(page, [
      [x1, y1],
      [x1 - 5 * ux - 2.2 * uy, y1 - 5 * uy + 2.2 * ux],
      [x1 - 5 * ux + 2.2 * uy, y1 - 5 * uy - 2.2 * ux],
    ])
  }

  region(id, page, x0, y0, x1, y1) {
    this.regions[id] = { page: page.index, x0, y0, x1, y1 }
  }

  /** Breaks `words` into lines of `width`, the first `indent` shorter. */
  lineBreaks(words, font, size, width, indent = 0) {
    const space = this.width(font, ' ', size)
    const lines = []
    let line = []
    let used = indent
    for (const word of words) {
      const w = this.width(font, word, size)
      if (line.length && used + space + w > width) {
        lines.push(line)
        line = []
        used = 0
      }
      used += (line.length ? space : 0) + w
      line.push(word)
    }
    if (line.length) lines.push(line)
    return lines
  }

  /** Sets one line of `words` at (x, base), justified to `width` when asked. */
  setLine(page, id, words, font, size, x, base, width, justify) {
    const space = this.width(font, ' ', size)
    const natural = words.reduce(
      (sum, word) => sum + this.width(font, word, size),
      space * (words.length - 1),
    )
    const tw =
      justify && words.length > 1 ? (width - natural) / (words.length - 1) : 0
    const item = this.text(page, font, size, x, base, words.join(' '), tw)
    item.words = []
    const line = this.lines++
    let pen = x
    let at = 0
    for (const text of words) {
      const w = this.width(font, text, size)
      const word = {
        text,
        item,
        at,
        page: page.index,
        line,
        x0: pen,
        x1: pen + w,
        base,
        size,
      }
      item.words.push(word)
      if (id) (this.words[id] ??= []).push(word)
      pen += w + space + tw
      at += text.length + 1
    }
    return item
  }

  /** The box of a run of words, one quad's worth per line: [page, x0, x1, base, size]. */
  lineBoxes(words) {
    const boxes = []
    for (const word of words) {
      const last = boxes.at(-1)
      if (last && last.line === word.line) last.x1 = word.x1
      else boxes.push({ ...word })
    }
    return boxes
  }
}

/** Columns of a page, filled in turn, then the next page's. */
export class Flow {
  /** `columns(pageIndex)` lists the page's columns [{ x, w, top, bottom }]. */
  constructor(layout, columns, newPage, page = newPage()) {
    this.layout = layout
    this.columns = columns
    this.newPage = newPage
    this.page = page
    this.column = 0
    this.y = this.cell.top
  }

  get cell() {
    return this.columns(this.page.index)[this.column]
  }

  /** Moves on to the next column, or the next page's first, until `h` fits. */
  ensure(h) {
    while (this.y + h > this.cell.bottom && this.y > this.cell.top) {
      if (this.column + 1 < this.columns(this.page.index).length) this.column++
      else {
        const page = this.newPage()
        if (page === this.page)
          throw new Error('the content overflows its page')
        this.page = page
        this.column = 0
      }
      this.y = this.cell.top
    }
  }

  skip(h) {
    this.y += h
  }

  /** A paragraph of `words`; its lines flow across columns and pages. */
  paragraph(
    id,
    words,
    {
      font = 'times',
      size = 9.5,
      leading = 11.5,
      justify = true,
      indent = 0,
      gap = 3,
    } = {},
  ) {
    const { layout } = this
    let rest = words
    let first = true
    while (rest.length) {
      this.ensure(leading)
      const cell = this.cell
      const lead = first ? indent : 0
      const [line] = layout.lineBreaks(rest, font, size, cell.w, lead)
      const last = line.length === rest.length
      const base = this.y + (leading - size) / 2 + 0.8 * size
      layout.setLine(
        this.page,
        id,
        line,
        font,
        size,
        cell.x + lead,
        base,
        cell.w - lead,
        justify && !last,
      )
      rest = rest.slice(line.length)
      this.y += leading
      first = false
    }
    this.y += gap
  }

  /** One line of heading text, kept with the lines after it. */
  heading(text, { font = 'timesB', size = 10.5, before = 8, after = 4 } = {}) {
    this.ensure(before + size + after + 24)
    this.y += before
    const base = this.y + 0.8 * size
    this.layout.text(this.page, font, size, this.cell.x, base, text)
    this.y += size + after
  }

  /** Space for a block `h` tall, at the column's top left: its box. */
  block(h) {
    this.ensure(h)
    const { x, w } = this.cell
    const box = { page: this.page, x, y: this.y, w, h }
    this.y += h
    return box
  }

  /**
   * A numbered display equation, centred. A part is { font, text, dy, size } or
   * { frac: [numerator, denominator] }, each a list of parts.
   */
  equation(id, parts, number) {
    const { layout } = this
    const size = 10
    const tall = parts.some((p) => p.frac)
    const h = tall ? 34 : 22
    const { page, x, y, w } = this.block(h)
    const run = (list, scale = 1) =>
      list.reduce(
        (sum, p) =>
          sum +
          layout.width(p.font, p.text, size * scale * (p.size ?? 1)) +
          (p.font === 'sym' ? 3 : 0),
        0,
      )
    const span = (p) =>
      p.frac ? Math.max(run(p.frac[0], 0.9), run(p.frac[1], 0.9)) + 4 : 0
    const total = parts.reduce((s, p) => s + (p.frac ? span(p) : run([p])), 0)
    const base = y + (tall ? 21 : 15)
    const left = x + (w - total) / 2
    let pen = left
    const put = (list, at, line, scale = 1) => {
      let cursor = at
      for (const p of list) {
        const s = size * scale * (p.size ?? 1)
        if (p.font === 'sym') cursor += 1.5
        layout.text(page, p.font, s, cursor, line + (p.dy ?? 0), p.text)
        cursor += layout.width(p.font, p.text, s) + (p.font === 'sym' ? 1.5 : 0)
      }
    }
    for (const p of parts) {
      if (p.frac) {
        const [top, bottom] = p.frac
        const width = span(p)
        put(top, pen + (width - run(top, 0.9)) / 2, base - 9, 0.9)
        put(bottom, pen + (width - run(bottom, 0.9)) / 2, base + 8, 0.9)
        layout.stroke(
          page,
          [
            [pen, base - 3.5],
            [pen + width, base - 3.5],
          ],
          0.5,
        )
        pen += width
      } else {
        put([p], pen, base)
        pen += run([p])
      }
    }
    layout.text(
      page,
      'times',
      size,
      x + w - layout.width('times', `(${number})`, size),
      base,
      `(${number})`,
    )
    layout.region(
      id,
      page,
      left - 3,
      base - (tall ? 20 : 11),
      left + total + 3,
      base + (tall ? 13 : 4),
    )
    this.y += 4
  }

  /**
   * A ruled table: `columns` lists { w, align }, `rows` lists the cells; the
   * first row is the header. Each cell's words are `${id}:r${row}c${col}`, each
   * row's region `${id}:r${row}`.
   */
  table(
    id,
    columns,
    rows,
    { font = 'times', size = 8.5, row = 12, width } = {},
  ) {
    const { layout } = this
    const head = font === 'times' ? 'timesB' : 'helvB'
    const total = columns.reduce((s, c) => s + c.w, 0)
    const h = rows.length * row + 6
    const { page, x, y, w } = this.block(h)
    const scale = (width ?? w) / total
    const left = x + (w - (width ?? w)) / 2
    const right = left + (width ?? w)
    layout.stroke(
      page,
      [
        [left, y + 1],
        [right, y + 1],
      ],
      1,
    )
    rows.forEach((cells, r) => {
      const base = y + 3 + r * row + 0.8 * size + (row - size) / 2
      let cell = left
      cells.forEach((text, c) => {
        const col = columns[c]
        const cw = col.w * scale
        const f = r ? font : head
        const tw = layout.width(f, text, size)
        const at = col.align === 'right' ? cell + cw - 3 - tw : cell + 3
        const item = layout.text(page, f, size, at, base, text)
        item.words = []
        const word = {
          text,
          item,
          at: 0,
          page: page.index,
          line: layout.lines++,
          x0: at,
          x1: at + tw,
          base,
          size,
        }
        item.words.push(word)
        layout.words[`${id}:r${r}c${c}`] = [word]
        layout.region(
          `${id}:r${r}c${c}`,
          page,
          cell,
          base - 0.8 * size - 1.5,
          cell + cw,
          base + 0.2 * size + 1.5,
        )
        cell += cw
      })
      layout.region(
        `${id}:r${r}`,
        page,
        left,
        base - 0.8 * size - 1.5,
        right,
        base + 0.2 * size + 1.5,
      )
      if (r === 0)
        layout.stroke(
          page,
          [
            [left, y + 3 + row],
            [right, y + 3 + row],
          ],
          0.5,
        )
    })
    layout.stroke(
      page,
      [
        [left, y + h - 1],
        [right, y + h - 1],
      ],
      1,
    )
    this.y += 4
  }

  /** A box for a figure `h` tall, drawn by `draw(box)`; its region is `id`. */
  figure(id, h, draw) {
    const box = this.block(h)
    this.layout.region(id, box.page, box.x, box.y, box.x + box.w, box.y + box.h)
    draw(box)
    this.y += 4
  }
}
