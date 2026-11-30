import {
  useEffect,
  useState,
  type CSSProperties,
  type HTMLAttributes,
} from 'react'
import { cn } from './cn.js'

type RevealProps = HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'section' | 'article' | 'aside' | 'figure' | 'li'
  /** Milliseconds between entering the view and starting. */
  delay?: number
}

/** Fades its children in and lifts them 1rem the first time they scroll into
 *  view, once. It renders shown: only an element out of view when the effect
 *  runs is hidden to be revealed, so content shows with no JS, and at once
 *  under `:root.still`. */
export function Reveal({
  as: Tag = 'div',
  delay = 0,
  className,
  style,
  ...props
}: RevealProps) {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const [state, setState] = useState<'shown' | 'armed' | 'in'>('shown')

  useEffect(() => {
    if (!element || typeof IntersectionObserver === 'undefined') return
    // A report out of view can only be the first: the observer stops at the
    // first one in view.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry!.isIntersecting) return setState('armed')
      observer.disconnect()
      setState((state) => (state === 'armed' ? 'in' : state))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])

  return (
    <Tag
      ref={setElement}
      className={cn(
        'mc-reveal',
        state !== 'shown' && `mc-reveal-${state}`,
        className,
      )}
      style={{ '--mc-reveal-delay': `${delay}ms`, ...style } as CSSProperties}
      {...props}
    />
  )
}
