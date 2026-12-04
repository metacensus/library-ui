// What `locate` and `ocr` make of the sampler's papers, written to
// `<dir>/evidence.json` for /pdf-reader's located example. Both run only here,
// in Node, over the bytes `generate` wrote. Each target names the outcome it
// expects, and a paper whose text moves fails the step rather than turning a
// mark into a quiet miss.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { locate } from '@metacensus/library-ui/pdf/locate'
import { ocr } from '@metacensus/library-ui/pdf/ocr'

const producer = 'library-ui sampler'

const OCR_SENTENCE = { exact: 'Zoul char gra pot dis fi dul bu gom mou gat' }

/** `words`: whether `locate` is given the words OCR read on the paper. */
const targets = [
  {
    id: 'quote',
    paper: 'two-column',
    label: 'A phrase in the text layer',
    sought: { exact: 'la mo dar chengoumpour' },
    expect: 'found',
  },
  {
    id: 'number',
    paper: 'two-column',
    label: 'A figure in Table 1',
    sought: { value: '61.8' },
    expect: 'found',
  },
  {
    id: 'ocr',
    paper: 'scan-plain',
    label: 'A sentence on a scan, through OCR',
    sought: OCR_SENTENCE,
    words: true,
    expect: 'found',
  },
  {
    id: 'missing',
    paper: 'two-column-revised',
    label: 'A phrase the second edition rewords',
    sought: { exact: 'zou fa se fok. Broul' },
    expect: 'missing',
  },
  {
    id: 'no-text',
    paper: 'scan-plain',
    label: 'The scan’s sentence, without OCR',
    sought: OCR_SENTENCE,
    expect: 'no-text',
  },
]

const outcome = (result) => ('reason' in result ? result.reason : 'found')

export async function evidence(dir) {
  const pdfs = {}
  const read = (paper) =>
    (pdfs[paper] ??= new Uint8Array(readFileSync(join(dir, `${paper}.pdf`))))
  const words = {}
  const located = []
  for (const { expect, words: ocred, ...target } of targets) {
    if (ocred) words[target.paper] ??= await ocr(read(target.paper))
    const result = await locate(read(target.paper), target.sought, {
      producer,
      ...(ocred && { words: words[target.paper] }),
    })
    if (outcome(result) !== expect)
      throw new Error(
        `${target.id}: expected ${expect}, got ${outcome(result)}`,
      )
    located.push({ ...target, result })
  }
  writeFileSync(
    join(dir, 'evidence.json'),
    JSON.stringify({ words, targets: located }, null, 2),
  )
}
