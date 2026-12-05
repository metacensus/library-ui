// The evidence the catalogue pages show: one fictional paper, made by
// scripts/evidence-paper.mjs, and what points into it. The paper's facts are the
// generator's, pasted in, as ../pdf/papers.ts does; a change to the generator
// re-pins them: test/evidence-model.test.mjs says when they are stale.
import type { Evidence, Link, Place, Subject } from '@metacensus/library-ui'
import type { PdfAnchor } from '@metacensus/library-ui/pdf/anchor'

/** What scripts/evidence-paper.mjs writes beside the paper, less its `authors` and `pages`, which nothing here reads. */
export type EvidencePaper = {
  file: string
  sha256: string
  title: string
  year: number
  anchors: Record<
    string,
    {
      page: number
      quote?: string
      prefix?: string
      suffix?: string
      quads: number[][]
    }
  >
}

export const paper: EvidencePaper = {
  file: '/evidence/evidence-paper.pdf',
  sha256: '35dcc8c1788323fe2610abede5ede0eae8bad85357ab8933e5bed2fbb09b0c5b',
  title:
    'Genotype-guided fluoropyrimidine dosing and severe toxicity in DPYD variant carriers: a retrospective cohort',
  year: 2026,
  anchors: {
    cohort: {
      page: 1,
      quote: '1,284 patients treated with capecitabine or 5-FU',
      prefix: ' toxicity. Methods: We reviewed ',
      suffix: ' across four centres between 201',
      quads: [[312.02, 610.69, 535.54, 610.69, 535.54, 621.19, 312.02, 621.19]],
    },
    carriers: {
      page: 1,
      quote: '91 (7.1%) carried a DPYD variant',
      prefix: ' between 2019 and 2024, of whom ',
      suffix: ' . Results: Severe (grade 3 or h',
      quads: [[324.88, 596.19, 480.73, 596.19, 480.73, 606.69, 324.88, 606.69]],
    },
    'tox-rates': {
      page: 1,
      quote: '46% of carriers and 22% of non-carriers',
      prefix: 'or higher) toxicity occurred in ',
      suffix: ' . Conclusions: Carrier status r',
      quads: [[286.81, 581.69, 472.69, 581.69, 472.69, 592.19, 286.81, 592.19]],
    },
    'dose-policy': {
      page: 1,
      quote: 'carriers started at 50% of the standard dose',
      prefix: 'wo. At the prospective centres, ',
      suffix: ' and were titrated upward when t',
      quads: [[112.11, 478.69, 316.95, 478.69, 316.95, 489.19, 112.11, 489.19]],
    },
    or: {
      page: 1,
      quote: 'carriers had an odds ratio of 2.9 (95% CI 1.9 to 4.4)',
      prefix: 'ours 9%. In the adjusted model, ',
      suffix: ' for severe toxicity compared wi',
      quads: [[106.43, 326.19, 345.77, 326.19, 345.77, 336.69, 106.43, 336.69]],
    },
    'table-noncarrier-rate': {
      page: 1,
      quote: '22%',
      quads: [[462, 251, 481.01, 251, 481.01, 261.5, 462, 261.5]],
    },
    'table-full-rate': {
      page: 1,
      quote: '62%',
      quads: [[462, 233, 481.01, 233, 481.01, 243.5, 462, 243.5]],
    },
    'table-reduced-rate': {
      page: 1,
      quote: '30%',
      quads: [[462, 215, 481.01, 215, 481.01, 225.5, 462, 225.5]],
    },
    'table-carrier-rate': {
      page: 1,
      quote: '46%',
      quads: [[462, 197, 481.01, 197, 481.01, 207.5, 462, 207.5]],
    },
    reduced: {
      page: 1,
      quote: 'starting at a reduced dose halved the rate of severe toxicity',
      prefix: 'Among carriers, ',
      suffix: ' from 62% to 30%, without a dete',
      quads: [[149.02, 175.19, 423.07, 175.19, 423.07, 185.69, 149.02, 185.69]],
    },
    forest: {
      page: 2,
      quads: [[68, 572, 544, 572, 544, 724, 68, 724]],
    },
    consistent: {
      page: 2,
      quote: 'The excess risk in carriers was similar across tumour types',
      prefix: ' with earlier prospective work. ',
      suffix: ' , although the confidence inter',
      quads: [[72, 512.69, 346.06, 512.69, 346.06, 523.19, 72, 523.19]],
    },
    limitation: {
      page: 2,
      quote: 'but this cohort was not randomised',
      prefix: 'ng the treatment they complete, ',
      suffix: ' and centres differed in when th',
      quads: [[72, 469.19, 234.77, 469.19, 234.77, 479.69, 72, 479.69]],
    },
  },
}

const anchorOf = (
  sha256: string,
  { page, quote, prefix, suffix, quads }: EvidencePaper['anchors'][string],
  confidence?: number,
): PdfAnchor => ({
  '@context': 'http://www.w3.org/ns/anno.jsonld',
  type: 'Annotation',
  ...(confidence !== undefined && {
    body: {
      producer: 'extractor v3',
      method: 'locate',
      time: '2026-11-30T08:12:00Z',
      confidence,
    },
  }),
  target: {
    source: { sha256 },
    selector: [
      {
        type: 'PdfQuadSelector',
        quads: quads.map((points) => ({ page, points })),
      },
      ...(quote
        ? [{ type: 'TextQuoteSelector' as const, exact: quote, prefix, suffix }]
        : []),
    ],
  },
})

/** The places the paper's generator anchored, a region and a page-only place
 *  and a missing one beside them, each with the words sought, and the claims and
 *  values that cite them. */
export function sampleEvidence(): Evidence {
  const { sha256 } = paper
  const places: Place[] = Object.entries(paper.anchors).map(([id, a]) => ({
    id,
    source: sha256,
    // An extractor that doubted this one.
    anchor: anchorOf(sha256, a, id === 'tox-rates' ? 0.8 : undefined),
    ...(id === 'forest' && {
      describes: 'Figure 1, the forest plot by tumour type',
    }),
  }))
  places.push(
    {
      id: 'followup-page',
      source: sha256,
      page: 2,
      quote: 'median follow-up of 14 months',
    },
    {
      id: 'deaths-missing',
      source: sha256,
      quote: 'toxicity-related deaths',
    },
  )
  const claim = (id: string, text: string): Subject => ({ id, text })
  const value = (id: string, label: string, text: string): Subject => ({
    id,
    label,
    text,
  })
  const cites = (subject: string, relation: string, ...at: string[]): Link[] =>
    at.map((place) => ({ subject, place, relation }))
  return {
    sources: [
      {
        sha256,
        title: paper.title,
        cite: `Example et al. ${paper.year}`,
        pdf: { url: paper.file, sha256 },
      },
    ],
    places,
    subjects: [
      claim(
        'claim-risk',
        'Carriers of a DPYD variant face about three times the odds of severe toxicity.',
      ),
      claim(
        'claim-dose',
        'Starting carriers at a reduced dose roughly halves their rate of severe toxicity.',
      ),
      claim('claim-tumour', 'The excess risk is similar across tumour types.'),
      claim('claim-followup', 'Follow-up was too short to judge survival.'),
      value('value-cohort', 'Cohort size', '1,284'),
      value('value-carriers', 'Carriers', '91 (7.1%)'),
      value('value-carrier-tox', 'Severe toxicity, carriers', '46%'),
      value('value-noncarrier-tox', 'Severe toxicity, non-carriers', '22%'),
      value('value-or', 'Adjusted odds ratio', '2.9 (1.9 to 4.4)'),
      value('value-deaths', 'Toxicity-related deaths', 'not reported'),
    ],
    links: [
      ...cites(
        'claim-risk',
        'supports',
        'or',
        'tox-rates',
        'table-carrier-rate',
      ),
      ...cites('claim-dose', 'supports', 'reduced', 'table-reduced-rate'),
      ...cites('claim-tumour', 'supports', 'consistent'),
      ...cites('claim-tumour', 'qualifies', 'forest'),
      ...cites('claim-followup', 'supports', 'followup-page'),
      ...cites('value-cohort', 'locates', 'cohort'),
      ...cites('value-carriers', 'locates', 'carriers'),
      ...cites(
        'value-carrier-tox',
        'locates',
        'table-carrier-rate',
        'tox-rates',
      ),
      ...cites('value-noncarrier-tox', 'locates', 'table-noncarrier-rate'),
      ...cites('value-or', 'locates', 'or'),
      ...cites('value-deaths', 'locates', 'deaths-missing'),
    ],
  }
}
