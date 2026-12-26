import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../ground/cn.js'
import { byTime, type Actor, type ActorProps, type Instant } from './actor.js'
import { HistoryList } from './history.js'

export type TimelineEvent = {
  id: string
  at: Instant
  actor: Actor
  act: ReactNode
  detail?: ReactNode
}

type TimelineProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> &
  ActorProps & {
    events: TimelineEvent[]
    label: string
    order?: 'oldest' | 'newest'
    /** `day`, the default, groups the events under a label per day, each
     *  showing its time; `none` lists them with their full date. */
    group?: 'day' | 'none'
    /** Shows the most recent this many, the rest behind a disclosure at the
     *  list's old end, which opens with no JS. */
    collapseAfter?: number
    /** The disclosure's words for the count folded. */
    showEarlierLabel?: (count: number) => string
  }

/** Everything that happened to one record, each actor's mark on one rail,
 *  grouped by day. An event added after mount rises in. */
export function Timeline({
  events,
  label,
  order = 'oldest',
  group = 'day',
  collapseAfter,
  showEarlierLabel = (n) =>
    n === 1 ? 'Show 1 earlier event' : `Show ${n} earlier events`,
  now,
  timeZone,
  toolLabel,
  className,
  ...props
}: TimelineProps) {
  const sorted = [...events].sort(
    order === 'oldest' ? byTime : (a, b) => byTime(b, a),
  )
  const folded =
    collapseAfter === undefined
      ? 0
      : Math.max(0, sorted.length - Math.max(0, collapseAfter))
  const rows = sorted.map((event, i) => ({
    ...event,
    earlier: order === 'oldest' ? i < folded : i >= sorted.length - folded,
  }))
  const earlier = folded > 0 && (
    <details
      className="mc-timeline-earlier"
      onToggle={(event) => {
        const first =
          event.currentTarget.parentElement?.querySelector<HTMLElement>(
            '.mc-history-row[data-earlier]',
          )
        if (!event.currentTarget.open || !first) return
        first.tabIndex = -1
        first.focus()
      }}
    >
      <summary className="mc-button mc-button-text">
        {showEarlierLabel(folded)}
      </summary>
    </details>
  )
  return (
    <div className={cn('mc-timeline', className)} {...props}>
      {order === 'oldest' && earlier}
      <HistoryList
        aria-label={label}
        rows={rows}
        group={group}
        now={now}
        timeZone={timeZone}
        toolLabel={toolLabel}
      />
      {order === 'newest' && earlier}
    </div>
  )
}
