import { useId, useRef, type ReactNode } from 'react'
import { cn } from '../ground/cn.js'
import { LOCALE } from '../ground/locale.js'
import {
  ActorMark,
  ActorName,
  When,
  partsOf,
  relative,
  type Actor,
  type ActorProps,
  type Instant,
} from './actor.js'

export type HistoryRow = {
  id: string
  at: Instant
  actor: Actor
  /** Words after the actor's name, on its line. */
  act?: ReactNode
  /** Under the line. */
  detail?: ReactNode
  /** Folded behind the list's `<details>` until it opens. */
  earlier?: boolean
}

/** One actor's consecutive rows within this span share a mark and a name. */
const RUN = 10 * 60 * 1000

const days = new Map<string, Intl.DateTimeFormat>()

/** `at`'s calendar day in `timeZone`, as days since the epoch. */
const dayOf = (at: Date, timeZone: string) => {
  let zoned = days.get(timeZone)
  if (!zoned) {
    zoned = new Intl.DateTimeFormat(LOCALE, {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    })
    days.set(timeZone, zoned)
  }
  const part = Object.fromEntries(
    zoned.formatToParts(at).map(({ type, value }) => [type, Number(value)]),
  )
  return Date.UTC(part.year!, part.month! - 1, part.day!) / 86_400_000
}

/** A day's label: from `now`, Today, Yesterday or a weekday within the week,
 *  else its date. */
function dayLabel(at: Date, timeZone: string, now?: Date) {
  const part = partsOf(at, timeZone)
  const date = `${part.day} ${part.month} ${part.year}`
  if (!now) return date
  const ago = dayOf(now, timeZone) - dayOf(at, timeZone)
  if (ago === 0) return 'Today'
  if (ago === 1) return 'Yesterday'
  if (ago > 1 && ago < 7) return part.weekday
  return date
}

/** A row's time within its day: today's in words from `now`, else its time
 *  and zone. */
function timeText(at: Date, timeZone: string, now?: Date) {
  if (now && dayOf(now, timeZone) === dayOf(at, timeZone))
    return relative(at, now)
  const part = partsOf(at, timeZone)
  return `${part.hour}:${part.minute} ${part.timeZoneName}`
}

type HistoryListProps = ActorProps & {
  rows: HistoryRow[]
  /** `day` groups the rows under a label per day; `none` lists them with
   *  their full time. */
  group?: 'day' | 'none'
  'aria-label'?: string
  /** A row being sent: its words dimmed under its actor, `label` in place of
   *  its time. It enters at the list's end. */
  pending?: { actor: Actor; detail: ReactNode; label: string }
  className?: string
}

/** The rows of a history, oldest first or as given, each actor's mark on one
 *  rail: Timeline's and CommentThread's. A row added after mount rises in; the
 *  first render is still. Internal. */
export function HistoryList({
  rows,
  group = 'day',
  now,
  timeZone = 'UTC',
  toolLabel,
  pending,
  className,
  'aria-label': label,
}: HistoryListProps) {
  const id = useId()
  // The rows of the first render, which arrive still.
  const first = useRef<Set<string>>(null)
  first.current ??= new Set(rows.map((row) => row.id))
  const known = first.current

  const row = (r: HistoryRow, i: number, all: HistoryRow[]) => {
    const at = new Date(r.at)
    const before = all[i - 1]
    const joins =
      before !== undefined &&
      !before.earlier === !r.earlier &&
      before.actor.kind === r.actor.kind &&
      before.actor.name === r.actor.name &&
      Math.abs(at.getTime() - new Date(before.at).getTime()) <= RUN
    return (
      <li
        key={r.id}
        className={cn(
          'mc-history-row mc-actor-said',
          !known.has(r.id) && 'mc-rise',
        )}
        data-kind={r.actor.kind}
        data-run={joins ? '' : undefined}
        data-earlier={r.earlier ? '' : undefined}
      >
        <span className="mc-history-mark" aria-hidden="true">
          {joins ? null : <ActorMark actor={r.actor} />}
        </span>
        <div className="mc-history-said">
          <div>
            <span className={joins ? 'mc-visually-hidden' : undefined}>
              <ActorName actor={r.actor} toolLabel={toolLabel} />{' '}
            </span>
            {r.act !== undefined && <>{r.act} </>}
            {group === 'day' ? (
              <time className="mc-history-at" dateTime={at.toISOString()}>
                {timeText(at, timeZone, now)}
              </time>
            ) : (
              <span className="mc-history-at">
                <When at={at} now={now} timeZone={timeZone} />
              </span>
            )}
          </div>
          {r.detail !== undefined && (
            <div className="mc-history-detail">{r.detail}</div>
          )}
        </div>
      </li>
    )
  }

  const groups: { day: number; rows: HistoryRow[] }[] = []
  if (group === 'day')
    for (const r of rows) {
      const day = dayOf(new Date(r.at), timeZone)
      const last = groups.at(-1)
      if (last?.day === day) last.rows.push(r)
      else groups.push({ day, rows: [r] })
    }

  return (
    <ol role="list" aria-label={label} className={cn('mc-history', className)}>
      {group === 'day'
        ? groups.map(({ day, rows }) => (
            <li
              key={day}
              className="mc-history-day"
              data-earlier={rows.every((r) => r.earlier) ? '' : undefined}
            >
              <p id={`${id}-${day}`} className="mc-history-date">
                {dayLabel(new Date(rows[0]!.at), timeZone, now)}
              </p>
              <ol
                role="list"
                aria-labelledby={`${id}-${day}`}
                className="mc-history-rows"
              >
                {rows.map(row)}
              </ol>
            </li>
          ))
        : rows.map(row)}
      {pending && (
        <li
          className="mc-history-row mc-history-pending mc-rise"
          data-kind={pending.actor.kind}
        >
          <span className="mc-history-mark" aria-hidden="true">
            <ActorMark actor={pending.actor} />
          </span>
          <div className="mc-history-said">
            <div>
              <ActorName actor={pending.actor} toolLabel={toolLabel} />{' '}
              <span className="mc-history-at">{pending.label}</span>
            </div>
            <div className="mc-history-detail">{pending.detail}</div>
          </div>
        </li>
      )}
    </ol>
  )
}
