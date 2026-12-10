import { useEffect, useRef, type ReactNode } from 'react'
import { cn } from '../../ground/cn.js'

type StickyBarProps = {
  /** Which edge of the viewport it sticks to. */
  side?: 'top' | 'bottom'
  children: ReactNode
  className?: string
}

/** The focus ring's reach: a 2px outline at a 2px offset. */
const RING = 4

/** A bar that sticks to the top or the bottom of the viewport and keeps a
 *  focused control clear of it. It publishes its height as
 *  `--mc-sticky-bar-<side>` on the root, which the page's scroll padding
 *  reads; a control the padding leaves under the bar is scrolled clear. */
export function StickyBar({
  side = 'top',
  children,
  className,
}: StickyBarProps) {
  const bar = useRef<HTMLDivElement>(null)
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
      root.style.removeProperty(name)
      document.removeEventListener('focusin', onFocus)
    }
  }, [side])
  return (
    <div
      ref={bar}
      className={cn('mc-sticky-bar', `mc-sticky-bar-${side}`, className)}
    >
      {children}
    </div>
  )
}
