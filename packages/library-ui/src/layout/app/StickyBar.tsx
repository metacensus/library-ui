import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '../../ground/cn.js'

type StickyBarProps = {
  /** Which edge of the viewport it sticks to. */
  side?: 'top' | 'bottom'
  /** A top bar's steps, laid out before the action row. */
  children?: ReactNode
  /** The one primary Button, at the action row's inline end. */
  action?: ReactNode
  /** The other Buttons, before it. */
  secondaryActions?: ReactNode
  /** A `StatusLine` beside the primary, such as "Saved 2 minutes ago". */
  actionStatus?: ReactNode
  /** A `danger` Button, at the row's inline start, apart from the rest. */
  destructiveAction?: ReactNode
  className?: string
}

/** The focus ring's reach: a 2px outline at a 2px offset. */
const RING = 4

/** A bar that sticks to the top or the bottom of the viewport and keeps a
 *  focused control clear of it: a long page's steps, or the actions of a form
 *  taller than the viewport, in one action row with one primary at its end;
 *  a short form keeps its actions inline, in `FormActions`. It publishes its
 *  height as `--mc-sticky-bar-<side>` on the root, which the page's scroll
 *  padding reads; a control the padding leaves under the bar is scrolled
 *  clear. While it is stuck it carries `data-stuck`, and a shadow fades in
 *  on the side facing the content; at rest it lies flat on its hairline. */
export function StickyBar({
  side = 'top',
  children,
  action,
  secondaryActions,
  actionStatus,
  destructiveAction,
  className,
}: StickyBarProps) {
  const bar = useRef<HTMLDivElement>(null)
  const sentinel = useRef<HTMLSpanElement>(null)
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    const el = bar.current!
    const root = document.documentElement
    const name = `--mc-sticky-bar-${side}`
    const observer = new ResizeObserver(([entry]) =>
      root.style.setProperty(
        name,
        `${entry?.borderBoxSize[0]?.blockSize ?? el.offsetHeight}px`,
      ),
    )
    observer.observe(el, { box: 'border-box' })
    // The sentinel sits where the bar would rest; once it has passed the
    // bar's edge, the bar is stuck. A top bar's edge is its inset, below a
    // section bar, which a resize can move, so a resize builds it again.
    let watch: IntersectionObserver | undefined
    const build = () => {
      watch?.disconnect()
      const inset =
        side === 'top' ? parseFloat(getComputedStyle(el).top) || 0 : 0
      watch = new IntersectionObserver(
        ([entry]) => {
          if (!entry) return
          const { top, bottom } = entry.boundingClientRect
          setStuck(
            !entry.isIntersecting &&
              (side === 'top' ? top < inset : bottom > window.innerHeight),
          )
        },
        { rootMargin: `${-inset}px 0px 0px 0px` },
      )
      watch.observe(sentinel.current!)
    }
    build()
    addEventListener('resize', build)
    const onFocus = (e: FocusEvent) => {
      const target = e.target as Element
      if (el.contains(target)) return
      const box = target.getBoundingClientRect()
      const edge = el.getBoundingClientRect()
      const top = Math.max(box.top - RING, edge.top)
      const bottom = Math.min(box.bottom + RING, edge.bottom)
      const left = Math.max(box.left - RING, edge.left)
      const right = Math.min(box.right + RING, edge.right)
      if (top >= bottom || left >= right) return
      const hit = document.elementFromPoint(
        (left + right) / 2,
        (top + bottom) / 2,
      )
      if (hit && el.contains(hit)) target.scrollIntoView({ block: 'nearest' })
    }
    document.addEventListener('focusin', onFocus)
    return () => {
      observer.disconnect()
      watch?.disconnect()
      removeEventListener('resize', build)
      root.style.removeProperty(name)
      document.removeEventListener('focusin', onFocus)
    }
  }, [side])
  const acts = action || secondaryActions || actionStatus || destructiveAction
  const marker = (
    <span ref={sentinel} className="mc-sticky-bar-sentinel" aria-hidden />
  )
  return (
    <>
      {side === 'top' && marker}
      <div
        ref={bar}
        data-stuck={stuck ? '' : undefined}
        className={cn('mc-sticky-bar', `mc-sticky-bar-${side}`, className)}
      >
        {children}
        {acts ? (
          <div className="mc-sticky-bar-actions">
            {destructiveAction ? (
              <span className="mc-sticky-bar-destructive">
                {destructiveAction}
              </span>
            ) : null}
            {secondaryActions}
            {actionStatus}
            {action}
          </div>
        ) : null}
      </div>
      {side === 'bottom' && marker}
    </>
  )
}
