import { useEffect, useState } from 'react'

/** Where content that arrives on scroll stands: `shown` as rendered, `armed`
 *  hidden below the view, `in` arriving once scrolled to. */
export type Arrival = 'shown' | 'armed' | 'in'

/** Arms `element` while it sits below its scroll container's view, and moves
 *  it in the first time it scrolls into view. One in view, or above it, at
 *  mount stays shown. `null` stays shown. Internal. */
export function useArrival(element: HTMLElement | null): Arrival {
  const [arrival, setArrival] = useState<Arrival>('shown')

  useEffect(() => {
    if (!element || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1]!
      if (entry.isIntersecting) {
        observer.disconnect()
        setArrival((arrival) => (arrival === 'armed' ? 'in' : arrival))
      } else if (
        entry.boundingClientRect.top >=
        (entry.rootBounds?.bottom ?? innerHeight)
      )
        setArrival((arrival) => (arrival === 'shown' ? 'armed' : arrival))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])

  return arrival
}
