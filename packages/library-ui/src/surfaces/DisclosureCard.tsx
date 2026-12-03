import type { DetailsHTMLAttributes, ReactNode } from 'react'
import { cn } from '../foundations/cn.js'

type DisclosureCardProps = DetailsHTMLAttributes<HTMLDetailsElement> & {
  summary: ReactNode
}

/** A card whose summary shows its detail: a native `<details>`, with no JS.
 *  `open` is the state it renders with; a parent that sets `open` and never
 *  copies `onToggle`'s `currentTarget.open` back falls out of step with the
 *  reader. */
export function DisclosureCard({
  summary,
  children,
  className,
  ...props
}: DisclosureCardProps) {
  return (
    <details className={cn('mc-disclosure', className)} {...props}>
      <summary className="mc-disclosure-summary">{summary}</summary>
      <div className="mc-disclosure-body">{children}</div>
    </details>
  )
}
