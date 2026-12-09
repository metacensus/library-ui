import { useMemo } from 'react'
import { configurePdf, AuditLayout } from '@metacensus/library-ui/pdf'
import { sampleEvidence } from './sample'

configurePdf({ assets: '/pdf-assets/' })

/** The sample's facts checked against its paper, in a layout. */
export default function AuditSampler() {
  const evidence = useMemo(sampleEvidence, [])
  return (
    <AuditLayout
      evidence={evidence}
      label="The review's facts"
      level={3}
      storageKey="audit-sampler"
      className="audit-sampler"
    />
  )
}
