import { useEffect, useRef, type CSSProperties } from 'react'
import { LogoArrowMorph, MetaCensusWordmark } from './marks/Marks.js'
import {
  LOCKUP_MARK_BOX,
  LOCKUP_VIEWBOX,
  WORDMARK_VIEWBOX,
} from './marks/geometry.js'
import { playEvidenceConsensus } from './playEvidenceConsensus.js'

const numbers = (viewBox: string) => viewBox.split(' ').map(Number)
const [, , lockupWidth = 1, lockupHeight = 1] = numbers(LOCKUP_VIEWBOX)
const [wordmarkX = 0, , wordmarkWidth = 1] = numbers(WORDMARK_VIEWBOX)
const percent = (part: number, whole: number) => `${(part / whole) * 100}%`

const aspectRatio = `${lockupWidth} / ${lockupHeight}`
const markBox: CSSProperties = {
  left: percent(LOCKUP_MARK_BOX.x, lockupWidth),
  top: percent(LOCKUP_MARK_BOX.y, lockupHeight),
  width: percent(LOCKUP_MARK_BOX.width, lockupWidth),
  height: percent(LOCKUP_MARK_BOX.height, lockupHeight),
}
const wordmarkBox: CSSProperties = {
  left: percent(wordmarkX, lockupWidth),
  width: percent(wordmarkWidth, lockupWidth),
  top: 0,
  height: '100%',
}

/** The footer's lockup, which plays evidence becoming consensus and settles back
 *  into the brand once it scrolls into view. It renders as the lockup, and
 *  `playEvidenceConsensus` runs the clock. */
export function EvidenceConsensus() {
  const root = useRef<HTMLSpanElement>(null)
  useEffect(() => playEvidenceConsensus(root.current!), [])
  return (
    <span
      ref={root}
      className="mc-evidence-consensus"
      role="img"
      aria-label="MetaCensus"
      style={{ aspectRatio }}
    >
      <span className="mc-evidence-consensus-sentence" aria-hidden>
        <span className="mc-evidence-consensus-lead">Evidence</span>
        <span className="mc-evidence-consensus-slot" />
        <span className="mc-evidence-consensus-trail">Consensus</span>
      </span>
      <span className="mc-evidence-consensus-mark" style={markBox}>
        <LogoArrowMorph progress={0} />
      </span>
      <span className="mc-evidence-consensus-wordmark" style={wordmarkBox}>
        <MetaCensusWordmark />
      </span>
    </span>
  )
}
