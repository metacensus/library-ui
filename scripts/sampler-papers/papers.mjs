// The sampler's sample papers: meaningless text in the forms papers take. Every
// number, word and speck is drawn from a seeded stream, so a run's bytes are
// the same as any other's. Nothing here is copied from anywhere, and no real
// person or work is named.
import { createHash } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { anchorsOf } from './anchors.mjs'
import { inkOf } from './ink.mjs'
import { Flow, Layout } from './layout.mjs'
import { inkFrom, photocopy, rotation, skew } from './photocopy.mjs'
import { drawPage, scanPage, start } from './vector.mjs'
import {
  number,
  paragraph,
  reference,
  sentence,
  stream,
  title,
  vocabulary,
} from './words.mjs'

const LETTER = [612, 792]
const AUTHOR = 'MetaCensus library-ui sampler'

/** The scans' pixels to a point. */
const DPI = 120
const K = DPI / 72

// Equation parts: italic variables, Symbol operators, small raised and lowered.
const v = (text) => ({ font: 'timesI', text })
const sub = (text) => ({ font: 'timesI', text, dy: 2.5, size: 0.7 })
const sup = (text) => ({ font: 'times', text, dy: -4, size: 0.7 })
const op = (text) => ({ font: 'sym', text })
const t = (text) => ({ font: 'times', text })

/** A header and `count` rows of a label and three figures. */
const dataRows = (data, vocab, count) => [
  [tidy(vocab[11]), vocab[12], vocab[13], vocab[14]],
  ...Array.from({ length: count }, (_, r) => [
    `${tidy(vocab[20 + r])} ${vocab[30 + r]}`,
    number(data, 100),
    number(data, 100),
    number(data, 10, 2),
  ]),
]

const tidy = (word) => word[0].toUpperCase() + word.slice(1)

const authors = (rnd, vocab, count) =>
  Array.from({ length: count }, () => {
    const name = vocab[40 + Math.floor(rnd() * 300)]
    return `${'ABCDEFGHJKLMNPRSTVWZ'[Math.floor(rnd() * 20)]}. ${tidy(name)}`
  }).join(', ')

const caption = (rnd, vocab, label) => [
  ...label.split(' '),
  ...sentence(rnd, vocab),
]

/** One run of figure data: a rising trend with noise, in [0, 1]. */
const series = (rnd, count, from, to) =>
  Array.from({ length: count }, (_, i) => {
    const noise = (rnd() + rnd() + rnd() + rnd() - 2) * 0.08
    return Math.min(
      0.98,
      Math.max(0.02, from + ((to - from) * i) / (count - 1) + noise),
    )
  })

function linePlot(layout, { page, x, y, w, h }, rnd, vocab) {
  const [l, r, top, b] = [x + 30, x + w - 10, y + 6, y + h - 22]
  layout.stroke(
    page,
    [
      [l, top],
      [l, b],
      [r, b],
    ],
    0.8,
  )
  const label = (text, x0, base) =>
    layout.text(page, 'helv', 6.5, x0, base, text)
  for (let i = 0; i <= 4; i++) {
    const at = l + ((r - l) * i) / 4
    layout.stroke(
      page,
      [
        [at, b],
        [at, b + 3],
      ],
      0.6,
    )
    const run = String(i * 25)
    label(run, at - layout.width('helv', run, 6.5) / 2, b + 11)
    const level = b - ((b - top) * i) / 4
    layout.stroke(
      page,
      [
        [l - 3, level],
        [l, level],
      ],
      0.6,
    )
    const tick = (i / 2).toFixed(1)
    label(tick, l - 5 - layout.width('helv', tick, 6.5), level + 2.3)
  }
  const draw = (values, width, gray) =>
    layout.stroke(
      page,
      values.map((value, i) => [
        l + ((r - l) * i) / (values.length - 1),
        b - (b - top) * value,
      ]),
      width,
      gray,
    )
  draw(series(rnd, 25, 0.15, 0.8), 1, 0)
  draw(series(rnd, 25, 0.3, 0.55), 0.8, 0.45)
  const axis = `${vocab[3]} ${vocab[9]}`
  layout.text(
    page,
    'helv',
    7,
    (l + r) / 2 - layout.width('helv', axis, 7) / 2,
    b + 20,
    axis,
  )
}

function blockDiagram(layout, { page, x, y, w, h }, rnd, vocab) {
  const [bw, bh] = [50, 24]
  const gap = (w - 4 * bw) / 5
  const centre = []
  for (let i = 0; i < 4; i++) {
    const x0 = x + gap + i * (bw + gap)
    const y0 = y + 14
    layout.box(page, x0, y0, x0 + bw, y0 + bh)
    const word = vocab[5 + Math.floor(rnd() * 40)]
    layout.text(
      page,
      'helv',
      7,
      x0 + (bw - layout.width('helv', word, 7)) / 2,
      y0 + 15,
      word,
    )
    centre.push(x0 + bw / 2)
    if (i)
      layout.arrow(page, [x0 - gap + 0.5, y0 + bh / 2], [x0 - 0.5, y0 + bh / 2])
  }
  const low = y + h - 10
  layout.stroke(
    page,
    [
      [centre[3], y + 14 + bh],
      [centre[3], low],
      [centre[1], low],
    ],
    0.8,
  )
  layout.arrow(page, [centre[1], low], [centre[1], y + 14 + bh + 0.5])
}

/** A paper of two columns: one layout, with `revised` adding and rewording. */
async function twoColumn({ revised }) {
  const seed = 11
  const vocab = vocabulary(seed)
  const { doc, fonts, measure } = await start({
    title: revised
      ? 'A two-column article, second edition'
      : 'A two-column article',
    author: AUTHOR,
  })
  const layout = new Layout(measure)
  const body = (id, count) => {
    const words = paragraph(stream(seed, id), vocab, count)
    // The second edition rewords one word of a marked phrase.
    if (revised && id === 'p6') words[6] = 'zorin'
    return words
  }

  const first = layout.addPage(...LETTER)
  const rnd = stream(seed, 'front')
  const heading = title(rnd, vocab)
  layout.text(
    first,
    'timesB',
    16,
    (612 - layout.width('timesB', heading, 16)) / 2,
    78,
    heading,
  )
  const by = authors(rnd, vocab, 3)
  layout.text(first, 'helv', 9, (612 - layout.width('helv', by, 9)) / 2, 98, by)
  const place = `Department of ${tidy(vocab[60])} ${tidy(vocab[70])}, ${tidy(vocab[80])}`
  layout.text(
    first,
    'helv',
    8,
    (612 - layout.width('helv', place, 8)) / 2,
    111,
    place,
  )
  layout.text(first, 'timesB', 9.5, 288, 134, 'Abstract')
  const abstract = new Flow(
    layout,
    () => [{ x: 96, w: 420, top: 140, bottom: 220 }],
    () => first,
    first,
  )
  abstract.paragraph('abs', body('abs', 4), { size: 9, leading: 11 })

  const top = abstract.y + 10
  const columns = (page) =>
    [54, 315].map((x) => ({ x, w: 243, top: page ? 60 : top, bottom: 732 }))
  const flow = new Flow(layout, columns, () => layout.addPage(...LETTER), first)
  const para = (id, count) => flow.paragraph(id, body(id, count))
  const caps = stream(seed, 'captions')

  // The paragraphs are numbered in order; `paras(from, to)` sets that range.
  const paras = (from, to) => {
    for (let i = from; i <= to; i++) para(`p${i}`)
  }
  flow.heading('1. Introduction', { before: 0 })
  paras(1, 1)
  if (revised) para('pnew', 5)
  paras(2, 4)
  flow.heading('2. Method')
  paras(5, 5)
  flow.equation(
    'eq1',
    [v('y'), sub('i'), op('='), op('α'), v('x'), sub('i'), op('+'), op('β')],
    1,
  )
  paras(6, 7)
  flow.equation(
    'eq2',
    [
      op('μ'),
      op('='),
      { frac: [[op('Σ'), v('x'), sub('i')], [v('n')]] },
      op('+'),
      op('δ'),
    ],
    2,
  )
  paras(8, 9)
  flow.equation(
    'eq3',
    [
      op('σ'),
      sup('2'),
      op('≤'),
      op('∫'),
      v('f'),
      t('('),
      v('x'),
      t(')'),
      v('dx'),
    ],
    3,
  )
  paras(10, 10)
  flow.figure('fig2', 82, (box) =>
    blockDiagram(layout, box, stream(seed, 'fig2'), vocab),
  )
  flow.paragraph('cap2', caption(caps, vocab, 'Figure 2.'), {
    size: 8.5,
    leading: 10,
  })
  flow.heading('3. Results')
  paras(11, 12)
  flow.paragraph('tabcap', caption(caps, vocab, 'Table 1.'), {
    size: 8.5,
    leading: 10,
    justify: false,
  })
  const data = stream(seed, 'table')
  flow.table(
    'tab1',
    [
      { w: 78 },
      { w: 55, align: 'right' },
      { w: 55, align: 'right' },
      { w: 55, align: 'right' },
    ],
    dataRows(data, vocab, 5),
  )
  paras(13, 14)
  flow.figure('fig1', 132, (box) =>
    linePlot(layout, box, stream(seed, 'fig1'), vocab),
  )
  flow.paragraph('cap1', caption(caps, vocab, 'Figure 1.'), {
    size: 8.5,
    leading: 10,
  })
  paras(15, 17)
  flow.heading('4. Discussion')
  paras(18, 32)
  flow.heading('5. Conclusion')
  paras(33, 34)
  flow.heading('References')
  const refs = stream(seed, 'references')
  for (let i = 1; i <= 8; i++)
    flow.paragraph(`ref${i}`, [`[${i}]`, ...reference(refs, vocab)], {
      size: 8.5,
      leading: 10,
      justify: false,
    })

  for (const page of layout.pages) drawPage(doc, fonts, page)
  return { layout, doc }
}

/** An article of one column, and a wide table on a landscape page. */
async function singleColumn() {
  const seed = 22
  const vocab = vocabulary(seed)
  const { doc, fonts, measure } = await start({
    title: 'A single-column article',
    author: AUTHOR,
  })
  const layout = new Layout(measure)
  const body = (id, count) => paragraph(stream(seed, id), vocab, count)

  const first = layout.addPage(...LETTER)
  const rnd = stream(seed, 'front')
  const heading = title(rnd, vocab)
  layout.text(first, 'helvB', 17, 72, 90, heading)
  layout.text(first, 'helv', 9.5, 72, 110, authors(rnd, vocab, 2))
  const top = 130
  const flow = new Flow(
    layout,
    (page) => [{ x: 72, w: 468, top: page ? 72 : top, bottom: 720 }],
    () => layout.addPage(...LETTER),
    first,
  )
  const prose = { size: 10.5, leading: 13.5 }
  const section = (name) =>
    flow.heading(name, { font: 'helvB', size: 11, before: 10 })
  section('Summary')
  flow.paragraph('s1', body('s1', 5), prose)
  section('Setting')
  flow.paragraph('s2', body('s2', 6), prose)
  flow.paragraph('s3', body('s3', 6), prose)
  const data = stream(seed, 'table')
  flow.paragraph('cap1', caption(data, vocab, 'Table 1.'), {
    ...prose,
    justify: false,
  })
  flow.table(
    'tab1',
    [
      { w: 140 },
      { w: 90, align: 'right' },
      { w: 90, align: 'right' },
      { w: 90, align: 'right' },
    ],
    dataRows(data, vocab, 4),
    { font: 'helv', size: 9, row: 13, width: 420 },
  )
  section('Findings')
  flow.paragraph('s4', body('s4', 7), prose)
  flow.paragraph('s5', body('s5', 7), prose)
  flow.paragraph('s6', body('s6', 6), prose)
  section('Reading the tables')
  flow.paragraph('s7', body('s7', 6), prose)
  flow.paragraph('s8', body('s8', 7), prose)
  flow.paragraph('s9', body('s9', 5), prose)
  flow.paragraph('s10', body('s10', 7), prose)
  flow.paragraph('s11', body('s11', 6), prose)
  section('Remarks')
  flow.paragraph('s12', body('s12', 7), prose)
  flow.paragraph('s13', body('s13', 6), prose)
  flow.paragraph('s14', body('s14', 7), prose)

  // The wide table sets across a landscape page, which the file turns by /Rotate.
  const wide = new Flow(
    layout,
    () => [{ x: 54, w: 684, top: 60, bottom: 570 }],
    () => layout.addPage(792, 612, 90),
  )
  wide.paragraph('cap2', caption(data, vocab, 'Table 2.'), {
    size: 10,
    leading: 13,
    justify: false,
  })
  wide.skip(6)
  wide.table(
    'wide',
    [
      { w: 110 },
      ...Array.from({ length: 9 }, () => ({ w: 64, align: 'right' })),
    ],
    [
      ['Sample', ...Array.from({ length: 9 }, (_, c) => tidy(vocab[100 + c]))],
      ...Array.from({ length: 13 }, (_, r) => [
        `${tidy(vocab[120 + r])} ${vocab[140 + r]}`,
        ...Array.from({ length: 9 }, () => number(data, 1000, 1)),
      ]),
    ],
    { font: 'helv', size: 9, row: 24 },
  )
  for (const page of layout.pages) drawPage(doc, fonts, page)
  return { layout, doc }
}

/** The ink, the copier's settings and the layer of one scanned article. */
async function scanned(seed, titleText) {
  const vocab = vocabulary(seed)
  const { doc, fonts, measure } = await start({
    title: titleText,
    author: AUTHOR,
  })
  const layout = new Layout(measure)
  const body = (name, count) => paragraph(stream(seed, name), vocab, count)
  const prose = { font: 'helv', size: 11, leading: 14, justify: false }

  const flow = new Flow(
    layout,
    (page) => [{ x: 66, w: 480, top: page ? 70 : 150, bottom: 715 }],
    () => layout.addPage(...LETTER),
  )
  const first = flow.page
  const rnd = stream(seed, 'front')
  const heading = title(rnd, vocab)
  layout.text(first, 'helvB', 17, 66, 92, heading)
  layout.text(first, 'helv', 9.5, 66, 112, authors(rnd, vocab, 2))
  flow.heading('Introduction', { font: 'helvB', size: 11.5, before: 0 })
  flow.paragraph('p1', body('p1', 5), prose)
  flow.paragraph('p2', body('p2', 6), prose)
  flow.paragraph('p3', body('p3', 5), prose)
  const data = stream(seed, 'table')
  flow.paragraph('cap1', caption(data, vocab, 'Table 1.'), {
    ...prose,
    size: 10,
  })
  flow.table(
    'tab1',
    [
      { w: 150 },
      { w: 100, align: 'right' },
      { w: 100, align: 'right' },
      { w: 100, align: 'right' },
    ],
    dataRows(data, vocab, 4),
    { font: 'helv', size: 10, row: 15, width: 450 },
  )
  flow.heading('Results', { font: 'helvB', size: 11.5 })
  flow.paragraph('p4', body('p4', 5), prose)
  flow.figure('fig1', 170, (box) =>
    barChart(layout, box, stream(seed, 'fig1'), vocab),
  )
  flow.paragraph('cap2', caption(data, vocab, 'Figure 1.'), {
    ...prose,
    size: 10,
  })
  flow.paragraph('p5', body('p5', 6), prose)
  flow.paragraph('p6', body('p6', 5), prose)

  return { layout, doc, fonts }
}

function barChart(layout, { page, x, y, w, h }, rnd, vocab) {
  const [l, r, top, b] = [x + 30, x + w - 10, y + 6, y + h - 24]
  layout.stroke(
    page,
    [
      [l, top],
      [l, b],
      [r, b],
    ],
    1,
  )
  const heights = Array.from({ length: 6 }, () => 0.2 + 0.7 * rnd())
  const slot = (r - l) / heights.length
  heights.forEach((height, i) => {
    const x0 = l + slot * (i + 0.2)
    layout.rect(
      page,
      x0,
      b - (b - top) * height,
      x0 + slot * 0.6,
      b - 0.5,
      i % 2 ? 0.45 : 0,
    )
    const word = vocab[15 + i]
    layout.text(
      page,
      'helv',
      8,
      x0 + (slot * 0.6 - layout.width('helv', word, 8)) / 2,
      b + 11,
      word,
    )
  })
  for (let i = 0; i <= 4; i++) {
    const level = b - ((b - top) * i) / 4
    layout.stroke(
      page,
      [
        [l - 3, level],
        [l, level],
      ],
      0.8,
    )
    const tick = String(i * 20)
    layout.text(
      page,
      'helv',
      8,
      l - 6 - layout.width('helv', tick, 8),
      level + 2.8,
      tick,
    )
  }
}

/** A short note whose words carry accents and whose lines end in hyphens. */
async function accented() {
  const { doc, fonts, measure } = await start({
    title: 'A note with accents and hyphenated lines',
    author: AUTHOR,
  })
  const layout = new Layout(measure)
  const first = layout.addPage(...LETTER)
  layout.text(first, 'helvB', 16, 72, 90, 'Brâul zoé, a note')
  const prose = { font: 'times', size: 11, leading: 14, justify: false }
  const lines = [
    'Ki no brâul zoé shanet, la mo dar cheng-',
    'oumpour fa pim sim kasba trot. Plaët ke fa',
    'naïf kler, ga kal sou high-',
    'lighted bra. Dû mer zouve ba shaem.',
  ]
  lines.forEach((line, i) =>
    layout.setLine(
      first,
      'note',
      line.split(' '),
      prose.font,
      prose.size,
      72,
      130 + i * prose.leading,
      468,
      false,
    ),
  )
  for (const page of layout.pages) drawPage(doc, fonts, page)
  return { layout, doc }
}

const OCR_SLIPS = [
  ['l', '1'],
  ['o', '0'],
  ['e', 'c'],
  ['a', 'o'],
  ['i', 'l'],
  ['u', 'n'],
]
function misread(layout, forced, seed) {
  const rnd = stream(seed, 'ocr')
  const slip = (word) => {
    const [from, to] = OCR_SLIPS.find(([c]) => word.includes(c)) ?? ['', '']
    return word.replace(from, to)
  }
  for (const [id, words] of Object.entries(layout.words)) {
    words.forEach((word, i) => {
      if (rnd() < 0.015 || forced.some(([f, n]) => f === id && n === i))
        word.ocr = slip(word.text)
    })
  }
  for (const page of layout.pages)
    for (const item of page.items)
      if (item.words)
        item.ocr = item.words.map((word) => word.ocr ?? word.text).join(' ')
}

const PAPERS = [
  {
    id: 'two-column',
    make: () => twoColumn({ revised: false }),
    marks: [
      ['abstract', 'phrase', 'abs', 2, 5],
      ['offset', 'phrase', 'p2', 3, 4],
      ['wrap', 'phrase', 'p2', 9, 5],
      ['page', 'phrase', 'p29', 11, 6],
      ['cell', 'phrase', 'tab1:r2c0', 0, 2],
      ['method', 'phrase', 'p6', 4, 5],
      ['caption', 'phrase', 'cap1', 2, 4],
      ['reference', 'phrase', 'ref3', 1, 3],
      ['plot', 'region', 'fig1'],
      ['equation', 'region', 'eq2'],
    ],
  },
  {
    id: 'two-column-revised',
    make: () => twoColumn({ revised: true }),
    marks: [],
  },
  {
    id: 'single-column',
    make: singleColumn,
    marks: [
      ['body', 'phrase', 's2', 3, 5],
      ['head', 'phrase', 'wide:r0c3', 0, 1],
      ['row', 'region', 'wide:r4'],
    ],
  },
  {
    id: 'scan-text',
    scan: {
      seed: 33,
      layer: true,
      passes: [
        {
          tan: 0.016,
          dx: 3,
          dy: -2,
          seed: 5,
          toner: 0.6,
          lo: 0.18,
          span: 0.35,
          dust: 0.0007,
        },
      ],
      forced: [['p2', 4]],
    },
    title: 'A scanned article with a text layer',
    marks: [
      ['lines', 'phrase', 'p1', 17, 9],
      ['misread', 'phrase', 'p2', 2, 5],
    ],
  },
  {
    id: 'scan-plain',
    scan: {
      seed: 44,
      layer: false,
      passes: [
        { tan: 0.014, dx: 3, dy: -2, seed: 7 },
        { tan: -0.008, dx: -2, dy: 3, seed: 9, toner: 0.55 },
      ],
    },
    title: 'A scanned article with no text layer',
    marks: [
      ['paragraph', 'block', 'p1'],
      ['chart', 'region', 'fig1'],
    ],
  },
  { id: 'accented', make: accented, marks: [] },
]

/** The pages of a scanned article: ink, copied; and its OCR layer. */
async function scan({ seed, layer, passes, forced = [] }, titleText) {
  const { layout, doc, fonts } = await scanned(seed, titleText)
  if (layer) misread(layout, forced, seed)
  const size = [Math.round(LETTER[0] * K), Math.round(LETTER[1] * K)]
  const maps = passes.map((pass) => skew(pass, size, K))
  const map = (point) => maps.reduce((at, next) => next(at), point)
  for (const page of layout.pages) {
    let gray
    let ink = inkOf(page, K).coverage()
    for (const pass of passes) {
      gray = photocopy(ink, size, K, pass)
      ink = inkFrom(gray)
    }
    const lines = []
    if (layer) {
      const { c, s } = rotation(passes[0].tan)
      for (const item of page.items) {
        if (item.t !== 'text') continue
        const [x, y] = map([item.x, item.base])
        lines.push({
          text: item.ocr ?? item.str,
          size: item.size,
          matrix: [c, -s, s, c, x, LETTER[1] - y],
        })
      }
    }
    scanPage(
      doc,
      fonts,
      { w: LETTER[0], h: LETTER[1] },
      { gray, width: size[0], height: size[1] },
      lines,
    )
  }
  return { layout, doc, map }
}

/**
 * Generates every paper. With a `dir`, empties it and writes each paper's
 * `<id>.pdf` there. Returns { id, file, sha256, pages, anchors } for each.
 */
export async function generate(dir) {
  if (dir) {
    rmSync(dir, { recursive: true, force: true })
    mkdirSync(dir, { recursive: true })
  }
  const papers = []
  for (const paper of PAPERS) {
    const { layout, doc, map } = paper.scan
      ? await scan(paper.scan, paper.title)
      : await paper.make()
    const bytes = await doc.save()
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    const file = `${paper.id}.pdf`
    if (dir) writeFileSync(join(dir, file), bytes)
    papers.push({
      id: paper.id,
      file,
      sha256,
      pages: layout.pages.map(({ w, h, rotate }) => ({
        view: rotate ? [0, 0, h, w] : [0, 0, w, h],
        rotate,
      })),
      anchors: anchorsOf(layout, paper.marks, sha256, map),
    })
  }
  return papers
}
