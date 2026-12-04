import { ToolIcon } from '../foundations/icons/ToolIcon.js'

export type PersonActor = { kind: 'person'; name: string }
/** Its version goes in its name: 'extractor v4'. */
export type ToolActor = { kind: 'tool'; name: string }
export type Actor = PersonActor | ToolActor

/** An instant, as a Date or an ISO 8601 string. */
export type Instant = Date | string

/** Orders by instant, oldest first; with `sort`, ties keep their given order. */
export const byTime = (a: { at: Instant }, b: { at: Instant }) =>
  new Date(a.at).getTime() - new Date(b.at).getTime()

/** The props every element naming actors and times takes. */
export type ActorProps = {
  /** Times read relative to it; without it they read date, time and zone. */
  now?: Date
  /** The IANA zone absolute times read in: 'UTC' by default. */
  timeZone?: string
  /** Said after a tool's name: 'tool' by default. */
  toolLabel?: string
}

const initials = (name: string) => {
  const words = name.split(/[\s.]+/).filter(Boolean)
  return [words[0], words.length > 1 ? words.at(-1) : undefined]
    .map((word) => (word ? [...word][0] : ''))
    .join('')
}

/** The glance: a person's initials in a disc, or a tool's icon in a square.
 *  Decoration: the name beside it says who. */
export function ActorMark({ actor }: { actor: Actor }) {
  return (
    <span className="mc-actor-mark" data-kind={actor.kind} aria-hidden>
      {actor.kind === 'tool' ? <ToolIcon /> : initials(actor.name)}
    </span>
  )
}

/** The actor's name, a tool's followed by the word that says it is one. */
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

const words = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

const relative = (at: Date, now: Date) => {
  let span = (at.getTime() - now.getTime()) / 1000
  for (const [unit, size] of UNITS) {
    if (Math.abs(Math.round(span)) < size)
      return words.format(Math.round(span), unit)
    span /= size
  }
}

const formats = new Map<string, Intl.DateTimeFormat>()

/** Throws a RangeError on a zone Intl does not know. */
const format = (timeZone: string) => {
  let zoned = formats.get(timeZone)
  if (!zoned) {
    zoned = new Intl.DateTimeFormat('en-US', {
      timeZone,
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

const absolute = (at: Date, timeZone: string) => {
  const part = Object.fromEntries(
    format(timeZone)
      .formatToParts(at)
      .map(({ type, value }) => [type, value]),
  )
  return `${part.day} ${part.month} ${part.year}, ${part.hour}:${part.minute} ${part.timeZoneName}`
}

/** A time: date, time and zone, or relative to `now`. Its text reads no
 *  clock and no reader's zone, so the server and the browser write the same.
 *  An `at` that is no instant, or an unknown `timeZone`, throws a RangeError. */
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
