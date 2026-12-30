import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../ground/cn.js'

type DescriptionListProps = Omit<
  HTMLAttributes<HTMLDListElement>,
  'children'
> & {
  items: { label: ReactNode; value: ReactNode }[]
  /** `grid` sets as many pairs side by side as its width holds; `rows` sets
   *  one pair per row, its label beside its value, for an inspector, a
   *  dialog or a comparison, stacking under 24rem of its own width. */
  layout?: 'grid' | 'rows'
  /** What an empty value is heard as; it is seen as a dash. */
  emptyLabel?: string
}

const empty = (value: ReactNode) =>
  value == null || value === false || value === ''

/** A record's label–value pairs. */
export function DescriptionList({
  items,
  layout = 'grid',
  emptyLabel = 'Not given',
  className,
  ...props
}: DescriptionListProps) {
  return (
    <dl className={cn('mc-dl', `mc-dl-${layout}`, className)} {...props}>
      {items.map(({ label, value }, i) => (
        <div key={i}>
          <dt>{label}</dt>
          {empty(value) ? (
            <dd className="mc-dl-empty">
              <span aria-hidden="true">—</span>
              <span className="mc-visually-hidden">{emptyLabel}</span>
            </dd>
          ) : (
            <dd>{value}</dd>
          )}
        </div>
      ))}
    </dl>
  )
}
