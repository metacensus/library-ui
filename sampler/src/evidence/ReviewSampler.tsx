import { useMemo, useState } from 'react'
import { Input, Label, SourceRef, type Evidence } from '@metacensus/library-ui'
import { configurePdf, ReviewLayout } from '@metacensus/library-ui/pdf'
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

/** A short review of the sample paper, in a layout. `paperless` strips every
 *  source of its file. */
export default function ReviewSampler({
  paperless = false,
}: {
  paperless?: boolean
}) {
  const evidence = useMemo(() => {
    const all = reviewEvidence()
    return paperless
      ? {
          ...all,
          sources: all.sources.map(({ sha256, title, cite }) => ({
            sha256,
            title,
            cite,
          })),
        }
      : all
  }, [paperless])
  const [landing, setLanding] = useState('')
  const ref = (subject: string) => (
    <SourceRef evidence={evidence} subject={subject}>
      {evidence.subjects.find((s) => s.id === subject)!.text}
    </SourceRef>
  )
  return (
    <ReviewLayout
      evidence={evidence}
      label="The review"
      storageKey={`review-sampler${paperless ? '-paperless' : ''}`}
      className="review-sampler"
      onLanded={({ place, resolution }) =>
        setLanding(`${place}: ${resolution}`)
      }
    >
      <div className="review-work">
        <Label htmlFor="review-note">Note</Label>
        <Input id="review-note" />
        <p>Where the reader found the last place shown: {landing || 'none'}</p>
        <p>{ref('claim-risk')}</p>
        <p>{ref('claim-tumour')}</p>
        <p>{ref('claim-followup')}</p>
        <p>The cohort held {ref('value-cohort')} patients.</p>
        <p>Toxicity-related deaths were {ref('value-deaths')}.</p>
      </div>
    </ReviewLayout>
  )
}
