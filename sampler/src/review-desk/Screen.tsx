import type { ReactNode } from 'react'

/** A route's content, under the `data-route` hook its specs find it by. */
export default function Screen({
  id,
  children,
}: {
  id: string
  children: ReactNode
}) {
  return (
    <div data-route={id} className="review-desk-screen">
      {children}
    </div>
  )
}
