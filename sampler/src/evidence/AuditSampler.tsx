import { useMemo } from 'react'
import { configurePdf, AuditLayout } from '@metacensus/library-ui/pdf'
import { sampleEvidence } from './sample'

configurePdf({ assets: '/pdf-assets/' })

/** The sample's facts checked against its paper, in a layout. `paperless`
 *  strips every source of its file. */
export default function AuditSampler({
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
  return (
    <AuditLayout
      evidence={evidence}
      label="The review's facts"
      level={3}
      storageKey={`audit-sampler${paperless ? '-paperless' : ''}`}
      className="audit-sampler"
    />
  )
}
