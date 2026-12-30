import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '../ground/cn.js'

type SwapProps = {
  /** What the content shows; a change swaps it. */
  value: string | number
  /** The content. It carries no `id`, since a leaving copy repeats it. */
  children: ReactNode
  /** `fade` crossfades; `blur` blurs and shrinks through the change, for an
   *  icon; `up` rolls the old copy out upward and the new one in from below,
   *  `down` the reverse. */
  effect?: 'fade' | 'blur' | 'up' | 'down'
  /** Content the box holds room for, hidden, so it keeps the widest state's
   *  width. */
  reserve?: ReactNode[]
  className?: string
}

/** Swaps its content in place when `value` changes: the old copy leaves as
 *  the new one enters, in one box. The first render, and the page with no
 *  JS, show the content plainly. It announces nothing. */
export function Swap({
  value,
  children,
  effect = 'fade',
  reserve,
  className,
}: SwapProps) {
  const [shown, setShown] = useState({ value, effect, key: 0 })
  // The content last shown, which leaves as the next value enters.
  const latest = useRef(children)
  useEffect(() => {
    latest.current = children
  })
  const [leaving, setLeaving] = useState<{
    children: ReactNode
    key: number
  } | null>(null)
  if (value !== shown.value) {
    setLeaving({ children: latest.current, key: shown.key })
    setShown({ value, effect, key: shown.key + 1 })
  }

  // A leaving copy that runs no animation goes at once.
  const [out, setOut] = useState<HTMLElement | null>(null)
  useEffect(() => {
    if (out && out.getAnimations().length === 0) setLeaving(null)
  }, [out])

  return (
    <span className={cn('mc-swap', `mc-swap-${shown.effect}`, className)}>
      <span key={shown.key} data-swapped={shown.key > 0 ? '' : undefined}>
        {children}
      </span>
      {leaving && (
        <span
          key={leaving.key}
          ref={setOut}
          className="mc-swap-out"
          aria-hidden="true"
          inert
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) setLeaving(null)
          }}
        >
          {leaving.children}
        </span>
      )}
      {reserve?.map((content, i) => (
        <span
          key={`reserve-${i}`}
          className="mc-swap-reserve"
          aria-hidden="true"
        >
          {content}
        </span>
      ))}
    </span>
  )
}
