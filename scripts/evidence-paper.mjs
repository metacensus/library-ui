// Writes the evidence sample's fictional paper, and the anchors of the phrases
// it links to, into the directory given (sampler/public/evidence).
// The layout places every phrase itself, so it knows each one's quads.
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { argv, stdout } from 'node:process'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

const out = argv[2] ?? join(import.meta.dirname, '../sampler/public/evidence')
const W = 612
const H = 792
const M = 72
const SIZE = 10.5
const LEAD = 14.5
const ink = rgb(0.15, 0.15, 0.18)

const doc = await PDFDocument.create()
const fixed = new Date('2026-01-01T00:00:00Z')
doc.setCreationDate(fixed)
doc.setModificationDate(fixed)
doc.setProducer('library-ui sketch')
doc.setCreator('library-ui sketch')
doc.setTitle('Genotype-guided fluoropyrimidine dosing (fictional sample)')
const regular = await doc.embedFont(StandardFonts.Helvetica)
const bold = await doc.embedFont(StandardFonts.HelveticaBold)
const italic = await doc.embedFont(StandardFonts.HelveticaOblique)

const round = (n) => Math.round(n * 100) / 100
const quad = (x0, y0, x1, y1) => [x0, y0, x1, y0, x1, y1, x0, y1].map(round)

const anchors = {}
let page
let pageNo = 0
let y = 0

function newPage() {
  page = doc.addPage([W, H])
  pageNo += 1
  y = H - M
  page.drawText(
    'Fictional sample paper for a library-ui sketch. Not real data.',
    { x: M, y: 36, size: 8, font: italic, color: rgb(0.45, 0.45, 0.5) },
  )
  page.drawText(String(pageNo), {
    x: W - M,
    y: 36,
    size: 8,
    font: regular,
    color: rgb(0.45, 0.45, 0.5),
  })
}

function ensure(height) {
  if (y - height < M) newPage()
}

function heading(text, size = 12.5) {
  ensure(size + LEAD * 2)
  y -= 6
  page.drawText(text, { x: M, y, size, font: bold, color: ink })
  y -= size + 6
}

/** `parts` mixes plain strings and { id, text } phrases, which never wrap. */
function paragraph(parts, { font = regular, size = SIZE } = {}) {
  const tokens = parts.flatMap((part) =>
    typeof part === 'string'
      ? part
          .split(/\s+/)
          .filter(Boolean)
          .map((text) => ({ text }))
      : [{ text: part.text, id: part.id }],
  )
  // The up to 32 characters of the paragraph each side of a phrase, as a
  // TextQuoteSelector holds them.
  for (const [at, token] of tokens.entries()) {
    if (!token.id) continue
    const before = tokens.slice(0, at).map((t) => t.text)
    const after = tokens.slice(at + 1).map((t) => t.text)
    token.prefix = before.length ? `${before.join(' ')} `.slice(-32) : undefined
    token.suffix = after.length ? ` ${after.join(' ')}`.slice(0, 32) : undefined
  }
  const width = W - 2 * M
  const space = font.widthOfTextAtSize(' ', size)
  const lines = [[]]
  let used = 0
  for (const token of tokens) {
    const w = font.widthOfTextAtSize(token.text, size)
    const line = lines.at(-1)
    if (line.length && used + space + w > width) {
      lines.push([token])
      used = w
    } else {
      used += (line.length ? space : 0) + w
      line.push(token)
    }
  }
  for (const line of lines) {
    ensure(LEAD)
    let x = M
    for (const [i, token] of line.entries()) {
      if (i) x += space
      const w = font.widthOfTextAtSize(token.text, size)
      if (token.id)
        anchors[token.id] = {
          page: pageNo,
          quote: token.text,
          prefix: token.prefix,
          suffix: token.suffix,
          quads: [quad(x, y - 0.22 * size, x + w, y + 0.78 * size)],
        }
      x += w
    }
    page.drawText(line.map((t) => t.text).join(' '), {
      x: M,
      y,
      size,
      font,
      color: ink,
    })
    y -= LEAD
  }
  y -= 6
}

function table(caption, rows, cellIds) {
  const cols = [M, M + 190, M + 290, M + 390]
  const rowH = 18
  ensure(rowH * (rows.length + 2))
  page.drawText(caption, { x: M, y, size: 9.5, font: bold, color: ink })
  y -= 8
  page.drawLine({
    start: { x: M, y },
    end: { x: W - M, y },
    thickness: 0.8,
    color: ink,
  })
  for (const [r, row] of rows.entries()) {
    y -= rowH - 4
    for (const [c, cell] of row.entries()) {
      const font = r === 0 ? bold : regular
      const size = 9.5
      page.drawText(cell, { x: cols[c], y, size, font, color: ink })
      const id = cellIds[`${r},${c}`]
      if (id) {
        const w = font.widthOfTextAtSize(cell, size)
        anchors[id] = {
          page: pageNo,
          quote: cell,
          quads: [quad(cols[c], y - 2.5, cols[c] + w, y + 8)],
        }
      }
    }
    y -= 4
    if (r === 0 || r === rows.length - 1)
      page.drawLine({
        start: { x: M, y },
        end: { x: W - M, y },
        thickness: r === 0 ? 0.5 : 0.8,
        color: ink,
      })
  }
  y -= 18
}

/** A forest plot of odds ratios, its region anchored whole. */
function forest(id, caption, rows) {
  const height = 30 + rows.length * 22 + 30
  ensure(height + 30)
  const top = y
  const axisX = (or) => M + 230 + Math.log(or / 0.5) * 75
  for (const [i, [label, or, lo, hi]] of rows.entries()) {
    const ry = top - 24 - i * 22
    page.drawText(label, {
      x: M,
      y: ry - 3,
      size: 9.5,
      font: regular,
      color: ink,
    })
    page.drawLine({
      start: { x: axisX(lo), y: ry },
      end: { x: axisX(hi), y: ry },
      thickness: 1.2,
      color: rgb(0.04, 0.29, 0.47),
    })
    page.drawRectangle({
      x: axisX(or) - 3.5,
      y: ry - 3.5,
      width: 7,
      height: 7,
      color: rgb(0.04, 0.29, 0.47),
    })
    page.drawText(`${or.toFixed(1)} (${lo.toFixed(1)}–${hi.toFixed(1)})`, {
      x: W - M - 90,
      y: ry - 3,
      size: 9,
      font: regular,
      color: ink,
    })
  }
  const bottom = top - 24 - rows.length * 22
  page.drawLine({
    start: { x: axisX(1), y: top - 8 },
    end: { x: axisX(1), y: bottom },
    thickness: 0.6,
    color: rgb(0.5, 0.5, 0.55),
    dashArray: [3, 3],
  })
  page.drawText('favours non-carriers   1.0   higher toxicity in carriers', {
    x: axisX(1) - 98,
    y: bottom - 12,
    size: 8,
    font: italic,
    color: rgb(0.4, 0.4, 0.45),
  })
  const captionY = bottom - 30
  page.drawText(caption, {
    x: M,
    y: captionY,
    size: 9.5,
    font: bold,
    color: ink,
  })
  anchors[id] = {
    page: pageNo,
    quads: [quad(M - 4, captionY - 6, W - M + 4, top + 4)],
  }
  y = captionY - 24
}

newPage()
page.drawText('Genotype-guided fluoropyrimidine dosing and severe', {
  x: M,
  y,
  size: 16,
  font: bold,
  color: ink,
})
y -= 20
page.drawText('toxicity in DPYD variant carriers: a retrospective cohort', {
  x: M,
  y,
  size: 16,
  font: bold,
  color: ink,
})
y -= 22
page.drawText(
  'A. Example, B. Sample, C. Placeholder · Journal of Sketches · 2026',
  {
    x: M,
    y,
    size: 10,
    font: italic,
    color: ink,
  },
)
y -= 26

heading('Abstract')
paragraph([
  'Background: Patients carrying reduced-function DPYD variants clear fluoropyrimidines slowly and are at risk of severe toxicity.',
  'Methods: We reviewed',
  { id: 'cohort', text: '1,284 patients treated with capecitabine or 5-FU' },
  'across four centres between 2019 and 2024, of whom',
  { id: 'carriers', text: '91 (7.1%) carried a DPYD variant' },
  '. Results: Severe (grade 3 or higher) toxicity occurred in',
  { id: 'tox-rates', text: '46% of carriers and 22% of non-carriers' },
  '. Conclusions: Carrier status remained the strongest predictor of severe toxicity after adjustment.',
])

heading('Methods')
paragraph([
  'Eligible patients were adults starting a fluoropyrimidine-containing regimen for any solid tumour. Genotyping for the four variants recommended by current guidance was performed before the first cycle at two centres and retrospectively from stored samples at the other two.',
  'At the prospective centres,',
  { id: 'dose-policy', text: 'carriers started at 50% of the standard dose' },
  'and were titrated upward when the first two cycles were tolerated. Toxicity was graded with CTCAE version 5 by two reviewers blinded to genotype.',
])
paragraph([
  'We estimated odds ratios for severe toxicity with logistic regression adjusted for age, sex, regimen, tumour type and baseline renal function. Sensitivity analyses excluded patients who received radiotherapy concurrently.',
])

heading('Results')
paragraph([
  'Of the 1,284 patients, the median age was 64 years and 52% were women. Colorectal cancer accounted for 61% of the cohort, breast 18%, gastric 12% and other tumours 9%.',
  'In the adjusted model,',
  { id: 'or', text: 'carriers had an odds ratio of 2.9 (95% CI 1.9 to 4.4)' },
  'for severe toxicity compared with non-carriers. Neutropenia and diarrhoea made up most severe events.',
])
table(
  'Table 1. Severe toxicity by genotype and starting dose',
  [
    ['Group', 'Patients', 'Grade 3+', 'Rate'],
    ['Non-carriers', '1,193', '262', '22%'],
    ['Carriers, full dose', '47', '29', '62%'],
    ['Carriers, reduced dose', '44', '13', '30%'],
    ['All carriers', '91', '42', '46%'],
  ],
  {
    '1,3': 'table-noncarrier-rate',
    '2,3': 'table-full-rate',
    '3,3': 'table-reduced-rate',
    '4,3': 'table-carrier-rate',
  },
)
paragraph([
  'Among carriers,',
  {
    id: 'reduced',
    text: 'starting at a reduced dose halved the rate of severe toxicity',
  },
  'from 62% to 30%, without a detectable difference in the number of completed cycles.',
])
forest(
  'forest',
  'Figure 1. Odds ratio for severe toxicity in carriers, by tumour type',
  [
    ['Colorectal', 3.1, 1.8, 5.2],
    ['Breast', 2.6, 1.1, 6.0],
    ['Gastric', 2.8, 1.0, 7.9],
    ['Other', 2.4, 0.7, 8.1],
  ],
)

heading('Discussion')
paragraph([
  'Our results agree with earlier prospective work.',
  {
    id: 'consistent',
    text: 'The excess risk in carriers was similar across tumour types',
  },
  ', although the confidence intervals for the smaller groups were wide and include no effect for other tumours.',
  'Genotype-guided dosing appears to protect carriers without reducing the treatment they complete,',
  { id: 'limitation', text: 'but this cohort was not randomised' },
  'and centres differed in when they genotyped.',
])
paragraph([
  'We could not assess long-term outcomes such as survival, because follow-up beyond six months was incomplete at two centres. Larger, prospective studies with survival endpoints are needed before the dose reduction can be called safe for efficacy as well as toxicity.',
])

const bytes = await doc.save({ useObjectStreams: false })
const sha256 = createHash('sha256').update(bytes).digest('hex')
mkdirSync(out, { recursive: true })
writeFileSync(join(out, 'evidence-paper.pdf'), bytes)
writeFileSync(
  join(out, 'evidence-paper.json'),
  JSON.stringify(
    {
      file: '/evidence/evidence-paper.pdf',
      sha256,
      title:
        'Genotype-guided fluoropyrimidine dosing and severe toxicity in DPYD variant carriers: a retrospective cohort',
      authors: 'Example, Sample and Placeholder',
      year: 2026,
      pages: pageNo,
      anchors,
    },
    null,
    2,
  ),
)
stdout.write(
  `evidence paper: ${pageNo} pages, ${Object.keys(anchors).length} anchors` +
    '\n',
)
