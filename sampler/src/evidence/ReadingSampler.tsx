import { useMemo } from 'react'
import { SourceRef } from '@metacensus/library-ui'
import { configurePdf, ReadingLayout } from '@metacensus/library-ui/pdf'
import { sampleEvidence } from './sample'

configurePdf({ assets: '/pdf-assets/' })

/** A short report on the sample paper, in a layout, a numbered note after each
 *  claim. `paperless` strips every source of its file. */
export default function ReadingSampler({
  paperless = false,
}: {
  paperless?: boolean
}) {
  const evidence = useMemo(() => {
    const all = sampleEvidence()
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
  const note = (subject: string, n: number) => (
    <SourceRef
      evidence={evidence}
      subject={subject}
      look="note"
      label={`Note ${n}`}
    >
      {String(n)}
    </SourceRef>
  )
  return (
    <ReadingLayout evidence={evidence}>
      <>
        <p>
          The cohort held 1,284 patients.{note('value-cohort', 1)} The excess
          risk was similar across tumour types.{note('claim-tumour', 2)}
        </p>
        <p>
          Follow-up was too short to judge survival.{note('claim-followup', 3)}{' '}
          No toxicity-related deaths were reported.{note('value-deaths', 4)}
        </p>
      </>
    </ReadingLayout>
  )
}
