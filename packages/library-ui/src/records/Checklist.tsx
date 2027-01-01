import { useId, type HTMLAttributes, type ReactNode } from 'react'
import { cn } from '../ground/cn.js'
import type { LinkProps } from '../ground/link.js'
import { Checkbox } from '../input/form.js'
import { Meter } from '../status/Meter.js'
import { rolled } from './rolled.js'

type ChecklistItem = {
  label: ReactNode
  done: boolean
  /** Where the step is done: while not done, its label links there. */
  href?: string
  /** The rest of the link's attributes, such as a router's `useLinkProps`. */
  linkProps?: LinkProps
  /** What the step needs, in a line under its label. */
  detail?: ReactNode
}

type ChecklistProps = Omit<
  HTMLAttributes<HTMLUListElement>,
  'children' | 'onToggle'
> & {
  items: ChecklistItem[]
  /** Makes each item a checkbox; the parent copies `done` back into `items`. */
  onToggle?: (index: number, done: boolean) => void
  /** A line over the progress naming what the steps are for. */
  label?: ReactNode
  /** The progress in words, over its bar: `2 of 5 done` by default. */
  progressLabel?: (done: number, total: number) => string
  doneLabel?: ReactNode
  notDoneLabel?: ReactNode
}

/** Items marked done or not done, under how many are done, in words and as a
 *  bar. A step not done keeps the ink and, given `href`, links to where it is
 *  done; a done step turns secondary, in its place. Read-only, it draws each
 *  mark and says its state in hidden words; with `onToggle`, each item is a
 *  native checkbox. */
export function Checklist({
  items,
  onToggle,
  label,
  progressLabel = (done, total) => `${done} of ${total} done`,
  doneLabel = 'Done',
  notDoneLabel = 'Not done',
  className,
  ...props
}: ChecklistProps) {
  const done = items.filter((item) => item.done).length
  const progress = progressLabel(done, items.length)
  const titleId = useId()
  const words = ({ label, done, href, linkProps, detail }: ChecklistItem) => (
    <>
      <span className="mc-checklist-label">
        {href && !done ? (
          <a {...linkProps} href={href}>
            {label}
          </a>
        ) : (
          label
        )}
      </span>
      {detail ? <span className="mc-checklist-detail">{detail}</span> : null}
    </>
  )
  return (
    <div className={cn('mc-checklist-box', className)}>
      <div className="mc-checklist-head">
        {label ? (
          <p id={titleId} className="mc-checklist-title">
            {label}
          </p>
        ) : null}
        <p className="mc-checklist-progress" aria-hidden="true">
          <span>{rolled(progress)}</span>
        </p>
        {items.length > 0 && (
          <Meter
            // Named by the title, else "Progress"; the count is its value.
            aria-label="Progress"
            aria-labelledby={label ? titleId : undefined}
            value={done}
            max={items.length}
            valueText={progress}
            className="mc-checklist-meter"
          />
        )}
      </div>
      <ul role="list" className="mc-checklist" {...props}>
        {/* Steps never reorder: a done step turns secondary in its place, so
            the index is the key and nothing flies. */}
        {items.map((item, i) =>
          onToggle ? (
            <li
              key={i}
              className={cn(
                'mc-checklist-toggle',
                item.done && 'mc-checklist-done',
              )}
            >
              <Checkbox
                label={words(item)}
                checked={item.done}
                onChange={(event) => {
                  // The check blurs in once toggled, never on first paint.
                  event.currentTarget
                    .closest('li')
                    ?.setAttribute('data-toggled', '')
                  onToggle(i, event.currentTarget.checked)
                }}
              />
            </li>
          ) : (
            <li
              key={i}
              className={cn(
                'mc-checklist-item',
                item.done && 'mc-checklist-done',
              )}
            >
              <span className="mc-checklist-status">
                {item.done ? doneLabel : notDoneLabel}
                {': '}
              </span>
              {words(item)}
            </li>
          ),
        )}
      </ul>
    </div>
  )
}
