import { useEffect, useState, type HTMLAttributes } from 'react'
import { cn } from '../ground/cn.js'
import { useArrival } from './arrival.js'

type StaggerProps = HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'ul' | 'ol' | 'dl' | 'section' | 'tbody'
  /** `mount` arrives as it first renders; `view` the first time it scrolls
   *  into view, as `Reveal` does. */
  on?: 'mount' | 'view'
}

/** Brings its children in one after another, each rising a
 *  `--mc-stagger-step` after the one before, the fourth onward with the
 *  fourth. Once they have all landed it settles: a child added later, or a
 *  re-render, lands at once. A new `key` staggers a new set. */
export function Stagger({
  as: Tag = 'div',
  on = 'mount',
  className,
  ...props
}: StaggerProps) {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const arrival = useArrival(on === 'view' ? element : null)
  const arriving = on === 'mount' || arrival === 'in'
  const [settled, setSettled] = useState(false)

  useEffect(() => {
    if (!element || !arriving || settled) return
    let live = true
    const rising = element
      .getAnimations({ subtree: true })
      .filter(
        (animation) =>
          (animation.effect as KeyframeEffect | null)?.target?.parentElement ===
          element,
      )
    void Promise.allSettled(rising.map((a) => a.finished)).then(
      () => live && setSettled(true),
    )
    return () => {
      live = false
    }
  }, [element, arriving, settled])

  return (
    <Tag
      ref={setElement}
      className={cn('mc-stagger', className)}
      data-arrival={on === 'view' ? arrival : undefined}
      data-settled={settled ? '' : undefined}
      {...props}
    />
  )
}
