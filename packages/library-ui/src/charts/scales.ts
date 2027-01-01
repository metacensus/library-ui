import { LOCALE } from '../ground/locale.js'

/** A continuous scale: a function from a value to a pixel, frozen. */
export type Scale<D> = ((value: D) => number) & {
  domain: readonly [D, D]
  range: readonly [number, number]
  /** About `count` values inside the domain, ascending; a zero-width domain has its one value. */
  ticks(count?: number): D[]
  format(value: D): string
  invert(px: number): D
}

/** A band scale: each key's band starts at its pixel and is `bandwidth` wide. */
export type BandScale = ((key: string) => number) & {
  keys: readonly string[]
  range: readonly [number, number]
  bandwidth: number
}

const COUNT = 5
const DAY = 864e5
const WEEK = 7 * DAY

const lerp = (a: number, b: number, u: number) => a * (1 - u) + b * u

/** A step of 1, 2 or 5 times a power of ten, the nearest in ratio to `raw`: `step.m * 10 ** step.e`. */
function niceStep(raw: number) {
  const e = Math.floor(Math.log10(raw))
  const f = raw / 10 ** e
  return {
    m:
      f >= Math.sqrt(50)
        ? 10
        : f >= Math.sqrt(10)
          ? 5
          : f >= Math.sqrt(2)
            ? 2
            : 1,
    e,
  }
}

/** `k` steps, an integer over a power of ten where the power is negative, so 3 times 0.1 is 0.3. */
const times = (k: number, { m, e }: { m: number; e: number }) =>
  e >= 0 ? k * m * 10 ** e : (k * m) / 10 ** -e

const between = (lo: number, hi: number, values: number[]) =>
  values.filter((v) => v >= lo && v <= hi)

const ends = ([a, b]: readonly [number, number]) =>
  [Math.min(a, b), Math.max(a, b)] as const

/** The scale over a domain mapped through `to`, whose ends land on the range's ends. */
function continuous<D>(
  domain: readonly [D, D],
  range: readonly [number, number],
  to: (value: D) => number,
  from: (t: number) => D,
  ticks: (count: number) => D[],
  format: (value: D) => string,
): Scale<D> {
  const [t0, t1] = [to(domain[0]), to(domain[1])]
  const [r0, r1] = range
  const scale = (value: D) =>
    t0 === t1 ? (r0 + r1) / 2 : lerp(r0, r1, (to(value) - t0) / (t1 - t0))
  return Object.freeze(
    Object.assign(scale, {
      domain: Object.freeze([...domain] as [D, D]),
      range: Object.freeze([...range] as [number, number]),
      ticks: (count = COUNT) =>
        t0 === t1 ? [domain[0]] : ticks(Math.max(1, count)),
      format,
      invert: (px: number) =>
        from(r0 === r1 ? t0 : lerp(t0, t1, (px - r0) / (r1 - r0))),
    }),
  )
}

const numbers = (locale: string) => {
  const { format } = new Intl.NumberFormat(locale, {
    maximumSignificantDigits: 12,
  })
  // `+ 0` makes -0 a 0, which would otherwise write "-0".
  return (value: number) => format(value + 0)
}

/**
 * A linear scale. Ticks fall on 1, 2 or 5 times 10^k; `nice` widens the domain to
 * the ticks' ends, in the domain's own direction.
 */
export function scaleLinear(
  domain: [number, number],
  range: [number, number],
  { nice = false, locale = LOCALE }: { nice?: boolean; locale?: string } = {},
): Scale<number> {
  const [lo, hi] = ends(domain)
  if (nice && lo < hi) {
    const step = niceStep((hi - lo) / COUNT)
    const [a, b] = [
      // A tolerance, so 0.3 / 0.1 = 2.999... is on its tick.
      times(Math.floor(lo / times(1, step) + 1e-9), step),
      times(Math.ceil(hi / times(1, step) - 1e-9), step),
    ]
    domain = domain[0] <= domain[1] ? [a, b] : [b, a]
  }
  return continuous(
    domain,
    range,
    (v) => v,
    (t) => t,
    (count) => {
      const [lo, hi] = ends(domain)
      const step = niceStep((hi - lo) / count)
      const k = Math.floor(lo / times(1, step))
      return between(
        lo,
        hi,
        Array.from(
          { length: Math.ceil((hi - lo) / times(1, step)) + 3 },
          (_, i) => times(k + i, step),
        ),
      )
    },
    numbers(locale),
  )
}

/** The values `mantissas` times each power of ten around `lo` to `hi`, ascending. */
function decades(lo: number, hi: number, mantissas: readonly number[]) {
  const first = Math.floor(Math.log10(lo)) - 1
  const last = Math.ceil(Math.log10(hi)) + 1
  return Array.from({ length: last - first + 1 }, (_, i) => first + i)
    .flatMap((e) =>
      // Parsed, not multiplied, so 1e-1 is the 0.1 a reader wrote.
      mantissas.map((m) => Number(`${m}e${e}`)),
    )
    .sort((a, b) => a - b)
}

/** `[lo, hi]` widened to the log ticks: 1, 2 and 5 per decade, or powers of ten past three decades. */
function niceLog(lo: number, hi: number): [number, number] {
  const widen = (mantissas: readonly number[]): [number, number] => {
    const grid = decades(lo, hi, mantissas)
    const a = grid.filter((g) => g <= lo * (1 + 1e-9)).length - 1
    const b = grid.findIndex((g) => g >= hi * (1 - 1e-9))
    // A zero-width domain takes the tick either side.
    return a < b ? [grid[a]!, grid[b]!] : [grid[a - 1]!, grid[b + 1]!]
  }
  const [a, b] = widen([1, 2, 5])
  return b / a > 1000 + 1e-6 ? widen([1]) : [a, b]
}

/**
 * A log scale, base 10, over a domain above 0. Ticks are 1, 2 and 5 per decade
 * across up to three decades, and powers of ten across more; `nice` widens the
 * domain to the ticks' ends, in the domain's own direction.
 */
export function scaleLog(
  domain: [number, number],
  range: [number, number],
  { nice = false, locale = LOCALE }: { nice?: boolean; locale?: string } = {},
): Scale<number> {
  if (!domain.every((d) => d > 0 && Number.isFinite(d)))
    throw new RangeError(
      `scaleLog domain must be finite and above 0, got [${domain.join(', ')}]`,
    )
  if (nice) {
    const [a, b] = niceLog(...ends(domain))
    domain = domain[0] <= domain[1] ? [a, b] : [b, a]
  }
  return continuous(
    domain,
    range,
    Math.log10,
    (t) => 10 ** t,
    () => {
      const [lo, hi] = ends(domain)
      const mantissas = Math.log10(hi / lo) <= 3 + 1e-9 ? [1, 2, 5] : [1]
      return between(lo, hi, decades(lo, hi, mantissas))
    },
    numbers(locale),
  )
}

/** The first of each month, as the month's index since year 0. */
function monthStart(index: number) {
  const date = new Date(0)
  date.setUTCFullYear(Math.floor(index / 12), ((index % 12) + 12) % 12, 1)
  return date.getTime()
}

/** Each UTC unit's length, to pick the one nearest the spacing a count asks for. */
const UNITS = [
  ['day', DAY],
  ['week', WEEK],
  ['month', 30.4375 * DAY],
  ['quarter', 91.3125 * DAY],
  ['year', 365.25 * DAY],
] as const

const MONTHS = { month: 1, quarter: 3 } as const

function timeTicks(lo: number, hi: number, count: number) {
  const target = (hi - lo) / count
  const [unit] = UNITS.reduce((best, u) =>
    Math.abs(Math.log(u[1] / target)) < Math.abs(Math.log(best[1] / target))
      ? u
      : best,
  )
  if (unit === 'day' || unit === 'week') {
    // Day 0, 1970-01-01, was a Thursday: Mondays are days 4, 11, ...
    const [from, step] = unit === 'day' ? [0, DAY] : [4 * DAY, WEEK]
    const first = Math.ceil((lo - from) / step)
    return between(
      lo,
      hi,
      Array.from(
        { length: Math.ceil((hi - lo) / step) + 2 },
        (_, i) => from + (first + i) * step,
      ),
    )
  }
  // Years step 1, 2, 5, 10, ... once a tick per year is closer than the spacing.
  const step =
    unit === 'year'
      ? 12 * Math.max(1, times(1, niceStep(target / (365.25 * DAY))))
      : MONTHS[unit]
  const month = (t: number) =>
    new Date(t).getUTCFullYear() * 12 + new Date(t).getUTCMonth()
  const first = Math.ceil(month(lo) / step)
  return between(
    lo,
    hi,
    Array.from(
      { length: Math.ceil((month(hi) - month(lo)) / step) + 2 },
      (_, i) => monthStart((first + i) * step),
    ),
  )
}

/**
 * A scale over UTC time. Ticks fall on UTC starts of a day, a week (Monday), a
 * month, a quarter or a year, whichever is nearest the spacing `count` asks
 * for; a span of decades steps by 2, 5, 10 years and on. A span under a day
 * can have no tick. `format` writes the day, month and year as `locale` does.
 */
export function scaleTime(
  domain: [Date, Date],
  range: [number, number],
  { locale = LOCALE }: { locale?: string } = {},
): Scale<Date> {
  const { format } = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
  const copy: [Date, Date] = [new Date(domain[0]), new Date(domain[1])]
  return continuous(
    copy,
    range,
    (d) => d.getTime(),
    (t) => new Date(t),
    (count) => {
      const [lo, hi] = ends([copy[0].getTime(), copy[1].getTime()])
      return timeTicks(lo, hi, count).map((t) => new Date(t))
    },
    format,
  )
}

/**
 * A band scale: one band per key, in the order given, with `padding` (0 to 1,
 * 0.1 by default) of a step between bands and at both ends. A range that runs
 * backwards puts the first key at its start all the same.
 */
export function scaleBand(
  keys: readonly string[],
  range: [number, number],
  { padding = 0.1 }: { padding?: number } = {},
): BandScale {
  const [r0, r1] = range
  const pad = Math.min(1, Math.max(0, padding))
  const step = Math.abs(r1 - r0) / (keys.length + pad)
  const bandwidth = step * (1 - pad)
  const at = new Map(keys.map((key, i) => [key, i]))
  const scale = (key: string) => {
    const i = at.get(key)
    if (i === undefined) return NaN
    const offset = pad * step + i * step
    return r1 >= r0 ? r0 + offset : r0 - offset - bandwidth
  }
  return Object.freeze(
    Object.assign(scale, {
      keys: Object.freeze([...keys]),
      range: Object.freeze([...range] as [number, number]),
      bandwidth,
    }),
  )
}
