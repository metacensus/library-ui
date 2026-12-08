import { barAt } from './marks/geometry.js'
import { RUN_MS, derive, type LockupFrame } from './evidenceConsensusSteps.js'

const PLAY_RATIO = 0.6
const playing = new Map<HTMLElement, () => void>()

/** Plays the lockup in `root`, an `EvidenceConsensus`, each time it enters
 *  view, and returns what stops it and leaves the lockup; called again on a root it plays, it returns that same stop. It writes inline
 *  `opacity` and `transform` and the morph's line ends, and no more. With
 *  `:root.still` set it never leaves the lockup. */
export function playEvidenceConsensus(root: HTMLElement): () => void {
  const first = playing.get(root)
  if (first) return first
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
    (entries) => {
      const entry = entries.at(-1)!
      if (still()) {
        armed = false
        return rest()
      }
      if (!entry.isIntersecting) {
        rest()
        armed = true
        show(derive(0), slot.offsetLeft)
      } else if (armed && entry.intersectionRatio >= PLAY_RATIO) {
        armed = false
        play()
      }
    },
    { threshold: [0, PLAY_RATIO] },
  )
  observer.observe(root)

  const stop = () => {
    observer.disconnect()
    rest()
    playing.delete(root)
  }
  playing.set(root, stop)
  return stop
}
