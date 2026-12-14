import { useMemo, useState } from 'react'
import {
  DescriptionList,
  Input,
  Label,
  MatchBadge,
  SourceRef,
  type Evidence,
} from '@metacensus/library-ui'
import {
  configurePdf,
  ReviewLayout,
  type PdfAnchor,
  type ReviewAside,
} from '@metacensus/library-ui/pdf'
import { papers } from '../pdf/papers'
import { sampleEvidence } from './sample'

configurePdf({ assets: '/pdf-assets/' })

const second = papers.find((paper) => paper.id === 'single-column')!

/** The sample's paper, and a second one whose first mark `claim-risk` and
 *  `claim-tumour` also cite. */
function reviewEvidence(): Evidence {
  const first = sampleEvidence()
  return {
    ...first,
    sources: [
      ...first.sources,
      {
        sha256: second.sha256,
        title: second.title,
        cite: 'Second et al. 2025',
        pdf: { url: `/papers/${second.file}`, sha256: second.sha256 },
      },
    ],
    places: [
      ...first.places,
      {
        id: 'second-body',
        source: second.sha256,
        anchor: second.marks[0]!.anchor,
      },
    ],
    links: [
      ...first.links,
      { subject: 'claim-risk', place: 'second-body', relation: 'supports' },
      { subject: 'claim-tumour', place: 'second-body', relation: 'qualifies' },
    ],
  }
}

/** The open subject's details: what it says, how it cites the place shown,
 *  and where the reader found that place. */
const details =
  (evidence: Evidence): ReviewAside =>
  (open) => {
    if (!open) return <p>Open a reference to see its details here.</p>
    const subject = evidence.subjects.find((s) => s.id === open.subject)!
    const link = evidence.links.find(
      (l) => l.subject === open.subject && l.place === open.place,
    )
    return (
      <DescriptionList
        items={[
          { label: subject.label ?? 'Claim', value: subject.text },
          { label: 'Cites it as', value: link?.relation ?? 'cited' },
          { label: 'Place', value: open.place },
          {
            label: 'Found',
            value: <MatchBadge resolution={open.resolution} />,
          },
        ]}
      />
    )
  }

type Selector = PdfAnchor['target']['selector'][number]
const of =
  <T extends string>(type: T) =>
  (s: Selector): s is Extract<Selector, { type: T }> =>
    s.type === type

/** A selection's words and the page it starts on. */
function saidOf(anchor: PdfAnchor | null) {
  if (!anchor) return 'none'
  const { selector } = anchor.target
  const page = selector.find(of('PdfQuadSelector'))?.quads[0]?.page
  const words = selector.find(of('TextQuoteSelector'))?.exact
  return `“${words}”, page ${page}`
}

/** A short review of the sample paper, in a layout, with the open subject's
 *  details beside the paper. */
export default function ReviewSampler() {
  const evidence = useMemo(reviewEvidence, [])
  const [landing, setLanding] = useState('')
  const [selection, setSelection] = useState<PdfAnchor | null>(null)
  const ref = (subject: string) => (
    <SourceRef evidence={evidence} subject={subject}>
      {evidence.subjects.find((s) => s.id === subject)!.text}
    </SourceRef>
  )
  return (
    <ReviewLayout
      evidence={evidence}
      label="The review"
      storageKey="review-sampler"
      className="review-sampler"
      aside={details(evidence)}
      asideLabel="The subject"
      onLanded={({ place, resolution }) =>
        setLanding(`${place}: ${resolution}`)
      }
      onSelect={setSelection}
    >
      <div className="review-work">
        <Label htmlFor="review-note">Note</Label>
        <Input id="review-note" />
        <p>Where the reader found the last place shown: {landing || 'none'}</p>
        <p>Selected in the paper: {saidOf(selection)}</p>
        <p>{ref('claim-risk')}</p>
        <p>{ref('claim-tumour')}</p>
        <p>{ref('claim-followup')}</p>
        <p>The cohort held {ref('value-cohort')} patients.</p>
        <p>Toxicity-related deaths were {ref('value-deaths')}.</p>
      </div>
    </ReviewLayout>
  )
}
