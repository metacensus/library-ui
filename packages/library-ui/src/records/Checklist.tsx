import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../foundations/cn.js'
import { Checkbox } from '../controls/form.js'

type ChecklistProps = Omit<
  HTMLAttributes<HTMLUListElement>,
  'children' | 'onToggle'
> & {
  items: { label: ReactNode; done: boolean }[]
  /** Makes each item a checkbox; the parent copies `done` back into `items`. */
  onToggle?: (index: number, done: boolean) => void
  doneLabel?: ReactNode
  notDoneLabel?: ReactNode
}

/** Items marked done or not done. Read-only, it draws each mark and says its
 *  state in hidden words; with `onToggle`, each item is a native checkbox. */
export function Checklist({
  items,
  onToggle,
  doneLabel = 'Done',
  notDoneLabel = 'Not done',
  className,
  ...props
}: ChecklistProps) {
  return (
    <ul role="list" className={cn('mc-checklist', className)} {...props}>
      {items.map(({ label, done }, i) =>
        onToggle ? (
          <li key={i}>
            <Checkbox
              label={label}
              checked={done}
              onChange={(event) => onToggle(i, event.currentTarget.checked)}
            />
          </li>
        ) : (
          <li
            key={i}
            className={cn('mc-checklist-item', done && 'mc-checklist-done')}
          >
            <span className="mc-checklist-status">
              {done ? doneLabel : notDoneLabel}
              {': '}
            </span>
            {label}
          </li>
        ),
      )}
    </ul>
  )
}
