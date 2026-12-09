import { useEffect, useRef } from 'react'
import { LogoArrowMorph, MetaCensusWordmark } from './marks/Marks.js'
import { playEvidenceConsensus } from './playEvidenceConsensus.js'

/** The footer's lockup: renders at rest, and `playEvidenceConsensus` plays it. */
export function EvidenceConsensus() {
  const root = useRef<HTMLSpanElement>(null)
  useEffect(() => playEvidenceConsensus(root.current!), [])
  return (
    <span
      ref={root}
      className="mc-evidence-consensus"
      role="img"
      aria-label="MetaCensus"
    >
      <span className="mc-evidence-consensus-sentence" aria-hidden>
        <span className="mc-evidence-consensus-lead">Evidence</span>
        <span className="mc-evidence-consensus-slot" />
        <span className="mc-evidence-consensus-trail">Consensus</span>
      </span>
      <span className="mc-evidence-consensus-mark">
        <LogoArrowMorph progress={0} />
      </span>
      <span className="mc-evidence-consensus-wordmark">
        <MetaCensusWordmark />
      </span>
    </span>
  )
}
