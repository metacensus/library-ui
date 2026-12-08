import { useEffect, useRef, type CSSProperties } from 'react'
import { LogoArrowMorph, MetaCensusWordmark } from './marks/Marks.js'
import {
  LOCKUP_MARK_BOX,
  LOCKUP_VIEWBOX,
  WORDMARK_VIEWBOX,
  barAt,
} from './marks/geometry.js'
import { RUN_MS, derive, type LockupFrame } from './evidenceConsensusSteps.js'

/** Enough of the lockup on screen to be worth starting. */
const PLAY_RATIO = 0.6

const numbers = (viewBox: string) => viewBox.split(' ').map(Number)
const [, , lockupWidth = 1, lockupHeight = 1] = numbers(LOCKUP_VIEWBOX)
const [wordmarkX = 0, , wordmarkWidth = 1] = numbers(WORDMARK_VIEWBOX)
const percent = (part: number, whole: number) => `${(part / whole) * 100}%`

/** The lockup's own shapes, as boxes in the lockup's box. */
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

/** Plays the lockup in `root`, an `EvidenceConsensus`, each time it enters
 *  view, and returns what stops it and leaves the lockup. It writes inline
 *  `opacity` and `transform` and the morph's line ends, and no more. With
 *  `:root.still` set it never leaves the lockup. */
export function playEvidenceConsensus(root: HTMLElement): () => void {
  const part = (name: string) =>
    root.querySelector<HTMLElement>(`.mc-evidence-consensus-${name}`)!
  const lead = part('lead')
  const trail = part('trail')
  const slot = part('slot')
  const mark = part('mark')
  const wordmark = part('wordmark')
  const lines = [...mark.querySelectorAll('line')]
  const still = () => document.documentElement.classList.contains('still')

  const setLines = (progress: number) =>
    lines.forEach((line, i) => {
      const bar = barAt(i, progress)
      for (const end of ['x1', 'y1', 'x2', 'y2'] as const) {
        const value = String(bar[end])
        if (line.getAttribute(end) !== value) line.setAttribute(end, value)
      }
    })

  let frame = 0
  let armed = false

  const rest = () => {
    cancelAnimationFrame(frame)
    frame = 0
    for (const el of [lead, trail, wordmark]) el.style.removeProperty('opacity')
    mark.style.removeProperty('transform')
    setLines(0)
  }

  const show = (f: LockupFrame, distance: number) => {
    lead.style.opacity = String(f.evidence)
    trail.style.opacity = String(f.consensus)
    wordmark.style.opacity = String(f.logo)
    mark.style.transform = `translateX(${distance * (1 - f.slide)}px)`
    setLines(f.mark)
  }

  const play = () => {
    const distance = slot.offsetLeft
    let start: number | undefined
    const step = (now: number) => {
      if (still()) return rest()
      start ??= now
      const t = now - start
      if (t >= RUN_MS) return rest()
      show(derive(t), distance)
      frame = requestAnimationFrame(step)
    }
    show(derive(0), distance)
    frame = requestAnimationFrame(step)
  }

  // Out of view and armed, the lockup waits as the mark alone; one already in
  // view at load stays the lockup.
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (still()) {
        armed = false
        return rest()
      }
      if (!entry!.isIntersecting) {
        rest()
        armed = true
        show(derive(0), slot.offsetLeft)
      } else if (armed && entry!.intersectionRatio >= PLAY_RATIO) {
        armed = false
        play()
      }
    },
    { threshold: [0, PLAY_RATIO] },
  )
  observer.observe(root)

  return () => {
    observer.disconnect()
    rest()
  }
}
