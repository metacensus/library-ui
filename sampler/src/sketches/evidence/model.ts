// The evidence sketch's nouns, and its fictional review over one paper.
// Proposal only: nothing here is exported from library-ui.
import type { PdfAnchor, PdfMark } from '@metacensus/library-ui/pdf'

/** A document, known by its bytes. */
export type Source = {
  file: string
  sha256: string
  title: string
  authors: string
  year: number
  pages: number
}

/** How a place lands on the file in hand. Detail, like "reanchored", is the domain's. */
export type Resolution = 'exact' | 'approximate' | 'page' | 'missing'

/** A part of a source: an anchor when one is known, else a page, else nothing. */
export type Place = {
  id: string
  resolution: Resolution
  page?: number
  quote?: string
  anchor?: PdfAnchor
  /** What a region shows, where there is no quote. */
  describes?: string
}

export type Relation = 'supports' | 'qualifies' | 'locates'

/** Anything in the UI that points into a source: a claim, a value, a verdict. */
export type Subject = {
  id: string
  kind: 'claim' | 'value'
  /** The claim's sentence, or the value's field name. */
  text: string
  /** The value itself, for a value. */
  value?: string
  /** The words in a claim that carry the link. */
  linkText?: string
  links: { place: string; relation: Relation }[]
}

type PaperJson = Source & {
  anchors: Record<string, { page: number; quote?: string; quads: number[][] }>
}

export type Evidence = {
  source: Source
  places: Record<string, Place>
  subjects: Subject[]
}

export async function loadEvidence(): Promise<Evidence> {
  const paper: PaperJson = await fetch('/evidence/evidence-paper.json').then(
    (r) => r.json(),
  )
  const places: Record<string, Place> = {}
  for (const [id, a] of Object.entries(paper.anchors)) {
    const anchor: PdfAnchor = {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      type: 'Annotation',
      target: {
        source: { sha256: paper.sha256 },
        selector: [
          {
            type: 'PdfQuadSelector',
            quads: a.quads.map((points) => ({ page: a.page, points })),
          },
          ...(a.quote
            ? [{ type: 'TextQuoteSelector' as const, exact: a.quote }]
            : []),
        ],
      },
    }
    places[id] = {
      id,
      resolution: 'exact',
      page: a.page,
      quote: a.quote,
      anchor,
    }
  }
  places.forest!.describes = 'Figure 1, the forest plot by tumour type'
  // An extractor that only found the page, and one that found nothing.
  places['followup-page'] = { id: 'followup-page', resolution: 'page', page: 2 }
  places['deaths-missing'] = { id: 'deaths-missing', resolution: 'missing' }
  return { source: paper, places, subjects: SUBJECTS }
}

const SUBJECTS: Subject[] = [
  {
    id: 'claim-risk',
    kind: 'claim',
    text: 'Carriers of a DPYD variant face about three times the odds of severe toxicity.',
    linkText: 'about three times the odds',
    links: [
      { place: 'or', relation: 'supports' },
      { place: 'tox-rates', relation: 'supports' },
      { place: 'table-carrier-rate', relation: 'supports' },
    ],
  },
  {
    id: 'claim-dose',
    kind: 'claim',
    text: 'Starting carriers at a reduced dose roughly halves their rate of severe toxicity.',
    linkText: 'roughly halves',
    links: [
      { place: 'reduced', relation: 'supports' },
      { place: 'table-reduced-rate', relation: 'supports' },
    ],
  },
  {
    id: 'claim-tumour',
    kind: 'claim',
    text: 'The excess risk is similar across tumour types.',
    linkText: 'similar across tumour types',
    links: [
      { place: 'consistent', relation: 'supports' },
      { place: 'forest', relation: 'qualifies' },
    ],
  },
  {
    id: 'claim-followup',
    kind: 'claim',
    text: 'Follow-up was too short to judge survival.',
    linkText: 'too short to judge survival',
    links: [{ place: 'followup-page', relation: 'supports' }],
  },
  {
    id: 'value-cohort',
    kind: 'value',
    text: 'Cohort size',
    value: '1,284',
    links: [{ place: 'cohort', relation: 'locates' }],
  },
  {
    id: 'value-carriers',
    kind: 'value',
    text: 'Carriers',
    value: '91 (7.1%)',
    links: [{ place: 'carriers', relation: 'locates' }],
  },
  {
    id: 'value-carrier-tox',
    kind: 'value',
    text: 'Severe toxicity, carriers',
    value: '46%',
    links: [
      { place: 'table-carrier-rate', relation: 'locates' },
      { place: 'tox-rates', relation: 'locates' },
    ],
  },
  {
    id: 'value-noncarrier-tox',
    kind: 'value',
    text: 'Severe toxicity, non-carriers',
    value: '22%',
    links: [{ place: 'table-noncarrier-rate', relation: 'locates' }],
  },
  {
    id: 'value-or',
    kind: 'value',
    text: 'Adjusted odds ratio',
    value: '2.9 (1.9 to 4.4)',
    links: [{ place: 'or', relation: 'locates' }],
  },
  {
    id: 'value-deaths',
    kind: 'value',
    text: 'Toxicity-related deaths',
    value: 'not reported',
    links: [{ place: 'deaths-missing', relation: 'locates' }],
  },
]

/** How a subject's links land, as words: the one summary every trigger shows. */
export function summary(places: Place[]): {
  state: 'one' | 'several' | 'page' | 'none'
  words: string
} {
  const located = places.filter((p) => p.resolution !== 'missing')
  const anchored = located.filter((p) => p.anchor)
  if (!located.length) return { state: 'none', words: 'not found in the paper' }
  if (!anchored.length)
    return {
      state: 'page',
      words: `page ${located[0]!.page} only, no exact place`,
    }
  if (anchored.length === 1) return { state: 'one', words: `1 place` }
  return { state: 'several', words: `${anchored.length} places` }
}

export const placesOf = (e: Evidence, s: Subject) =>
  s.links.map((l) => e.places[l.place]!).filter(Boolean)

/** Every subject that links to a place: the backlinks. */
export const subjectsAt = (e: Evidence, placeId: string) =>
  e.subjects.filter((s) => s.links.some((l) => l.place === placeId))

export const markOf = (
  place: Place,
  look: PdfMark['look'],
  color?: string,
): PdfMark | undefined =>
  place.anchor && {
    id: place.id,
    label: place.quote ?? place.describes ?? place.id,
    anchor: place.anchor,
    look,
    color,
  }
