// The evidence the catalogue pages and the sketch's sample app show: one
// fictional paper, made by scripts/evidence-paper.mjs, and what points into it.
import type { Evidence, Link, Place, Subject } from '@metacensus/library-ui'
import type { PdfAnchor } from '@metacensus/library-ui/pdf/anchor'

/** What scripts/evidence-paper.mjs writes beside the paper. */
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
 *  and a missing one beside them, and the claims and values that cite them. */
export function sampleEvidence(paper: EvidencePaper): Evidence {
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
    { id: 'followup-page', source: sha256, page: 2 },
    { id: 'deaths-missing', source: sha256 },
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
