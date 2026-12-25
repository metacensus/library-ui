import { useEffect, useRef, type ReactNode } from 'react'

let navigated = false

/** Marks that the app has left the address it opened on: from then on a
 *  screen arriving takes focus to its heading. */
export const markNavigated = () => {
  navigated = true
}

/** A route's content, under the `data-route` hook its specs find it by. Once
 *  the app has navigated, the screen's own `h1` takes focus when it first
 *  shows, so a reader starts on the new screen; a screen nested in another,
 *  such as a topic's tab, holds no `h1` of its own and moves nothing. */
export default function Screen({
  id,
  children,
}: {
  id: string
  children: ReactNode
}) {
  const self = useRef<HTMLDivElement>(null)
  const done = useRef(!navigated)
  useEffect(() => {
    if (done.current) return
    const heading = [
      ...(self.current?.querySelectorAll<HTMLElement>('h1') ?? []),
    ].find((h) => h.closest('[data-route]') === self.current)
    if (!heading) return
    done.current = true
    heading.tabIndex = -1
    heading.focus()
  })
  return (
    <div ref={self} data-route={id} className="review-desk-screen">
      {children}
    </div>
  )
}
