import { LOCALE } from '../ground/locale.js'
import { ToolIcon } from '../glyphs/icons/ToolIcon.js'
import { PersonMark } from '../records/PersonMark.js'

export type PersonActor = { kind: 'person'; name: string }
/** Its version goes in its name: 'extractor v4'. */
export type ToolActor = { kind: 'tool'; name: string }
export type Actor = PersonActor | ToolActor

export type Instant = Date | string

export const byTime = (a: { at: Instant }, b: { at: Instant }) =>
  new Date(a.at).getTime() - new Date(b.at).getTime()

export type ActorProps = {
  /** Times read relative to it; without it they read date, time and zone. */
  now?: Date
  /** The IANA zone absolute times read in: 'UTC' by default. */
  timeZone?: string
  /** Said after a tool's name: 'tool' by default. */
  toolLabel?: string
}

/** Decoration: the name beside it says who. */
export function ActorMark({ actor }: { actor: Actor }) {
  return actor.kind === 'tool' ? (
    <span className="mc-actor-mark" aria-hidden>
      <ToolIcon />
    </span>
  ) : (
    <PersonMark name={actor.name} size="compact" aria-hidden />
  )
}

export function ActorName({
  actor,
  toolLabel = 'tool',
}: {
  actor: Actor
  toolLabel?: string
}) {
  return (
    <span className="mc-actor-name">
      {actor.name}
      {actor.kind === 'tool' && ` (${toolLabel})`}
    </span>
  )
}

const UNITS = [
  ['second', 60],
  ['minute', 60],
  ['hour', 24],
  ['day', 7],
  ['week', 52 / 12],
  ['month', 12],
  ['year', Infinity],
] as const

const words = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' })

/** `at` in words from `now`: '3 hours ago', 'yesterday'. Internal. */
export const relative = (at: Date, now: Date) => {
  let span = (at.getTime() - now.getTime()) / 1000
  for (const [unit, size] of UNITS) {
    if (Math.abs(Math.round(span)) < size)
      return words.format(Math.round(span), unit)
    span /= size
  }
}

const formats = new Map<string, Intl.DateTimeFormat>()

const format = (timeZone: string) => {
  let zoned = formats.get(timeZone)
  if (!zoned) {
    zoned = new Intl.DateTimeFormat(LOCALE, {
      timeZone,
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZoneName: 'short',
    })
    formats.set(timeZone, zoned)
  }
  return zoned
}

/** `at`'s day, month, year, hour, minute and zone name, and its `weekday`,
 *  in `timeZone`. Internal. */
export const partsOf = (at: Date, timeZone: string) =>
  Object.fromEntries(
    format(timeZone)
      .formatToParts(at)
      .map(({ type, value }) => [type, value]),
  ) as Record<
    'day' | 'month' | 'year' | 'hour' | 'minute' | 'timeZoneName' | 'weekday',
    string
  >

const absolute = (at: Date, timeZone: string) => {
  const part = partsOf(at, timeZone)
  return `${part.day} ${part.month} ${part.year}, ${part.hour}:${part.minute} ${part.timeZoneName}`
}

/** Its text reads no clock and no reader's zone, so the server and the browser
 *  write the same. An `at` that is no instant, or an unknown `timeZone`, throws
 *  a RangeError. */
export function When({
  at,
  now,
  timeZone = 'UTC',
}: { at: Instant } & Omit<ActorProps, 'toolLabel'>) {
  const instant = new Date(at)
  return (
    <time className="mc-when" dateTime={instant.toISOString()}>
      {now ? relative(instant, now) : absolute(instant, timeZone)}
    </time>
  )
}
