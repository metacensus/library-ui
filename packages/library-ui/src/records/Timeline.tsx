import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../foundations/cn.js'
import {
  ActorMark,
  ActorName,
  When,
  byTime,
  type Actor,
  type ActorProps,
  type Instant,
} from './actor.js'

export type TimelineEvent = {
  id: string
  at: Instant
  actor: Actor
  act: ReactNode
  detail?: ReactNode
}

type TimelineProps = Omit<HTMLAttributes<HTMLOListElement>, 'children'> &
  ActorProps & {
    events: TimelineEvent[]
    label: string
    order?: 'oldest' | 'newest'
  }

export function Timeline({
  events,
  label,
  order = 'oldest',
  now,
  timeZone,
  toolLabel,
  className,
  ...props
}: TimelineProps) {
  const sorted = [...events].sort(
    order === 'oldest' ? byTime : (a, b) => byTime(b, a),
  )
  return (
    <ol
      role="list"
      aria-label={label}
      className={cn('mc-timeline', className)}
      {...props}
    >
      {sorted.map((event) => (
        <li
          key={event.id}
          className="mc-actor-said"
          data-kind={event.actor.kind}
        >
          <ActorMark actor={event.actor} />
          <div>
            <div>
              <ActorName actor={event.actor} toolLabel={toolLabel} />{' '}
              {event.act}
              {', '}
              <When at={event.at} now={now} timeZone={timeZone} />
            </div>
            {event.detail !== undefined && (
              <div className="mc-timeline-detail">{event.detail}</div>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}
