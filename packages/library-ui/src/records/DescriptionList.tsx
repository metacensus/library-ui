import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../foundations/cn.js'

type DescriptionListProps = Omit<
  HTMLAttributes<HTMLDListElement>,
  'children'
> & {
  items: { label: ReactNode; value: ReactNode }[]
}

const empty = (value: ReactNode) =>
  value == null || value === false || value === ''

/** A record's label–value pairs, in as many columns as its width holds. */
export function DescriptionList({
  items,
  className,
  ...props
}: DescriptionListProps) {
  return (
    <dl className={cn('mc-dl', className)} {...props}>
      {items.map(({ label, value }, i) => (
        <div key={i}>
          <dt>{label}</dt>
          {empty(value) ? <dd className="mc-dl-empty">—</dd> : <dd>{value}</dd>}
        </div>
      ))}
    </dl>
  )
}
