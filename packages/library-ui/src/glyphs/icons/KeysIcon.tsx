import { useId } from 'react'
import { cn } from '../../ground/cn.js'
import { KEY_HOLE, KEY_OUTLINE } from './KeyIcon.js'
import type { IconProps } from './icon.js'

/** The rail's cut in the keys' units: `KeyIcon`'s rail keeps its pixels at the
 *  pair's 85% scale only with its width and inset divided by 0.85. */
const RAIL = 'M11.027 11.027L3.532 18.522L3.432 20.119L11.776 11.776Z'

/** The ring is a circle of 8.5 units through both holes. `RING_WHOLE` is the
 *  whole circle, and the pieces below it are arcs of it. */
type Point = [number, number]
const BACK_HOLE: Point = [12.681, -0.278]
const FRONT_HOLE: Point = [18.055, 5.945]
const UNDER: Point = [14.294, -7.254]
const OPPOSITE: Point = [29.316, -3.781]
const at = ([x, y]: Point) => `${x} ${y}`
const RING_WHOLE = `M${at(BACK_HOLE)}A8.5 8.5 0 1 0 ${at(OPPOSITE)}A8.5 8.5 0 1 0 ${at(BACK_HOLE)}`
const RING_BACK = `M${at(BACK_HOLE)}A8.5 8.5 0 0 0 ${at(FRONT_HOLE)}`
const RING_FRONT = `M${at(FRONT_HOLE)}A8.5 8.5 0 1 0 ${at(UNDER)}`

/** The ring's width, and the width of the gap it leaves round itself where it
 *  crosses a key, in the keys' units. */
const RING = 2.353
const RING_GAP = 4.235

const ring = (d: string) => (
  <path d={d} stroke="currentColor" strokeWidth={RING} strokeLinecap="butt" />
)
const cut = (d: string, width: number, round = false) => (
  <path
    d={d}
    className="mc-keys-gap"
    strokeWidth={width}
    strokeLinecap="butt"
    strokeLinejoin={round ? 'round' : 'miter'}
  />
)

/** One key of the pair, with a gap of `edge` units round it that cuts whatever
 *  runs under. */
const key = (edge: number, transform?: string) => (
  <g transform={transform}>
    {cut(KEY_OUTLINE, 2 * edge, true)}
    {cut(KEY_HOLE, 1.882)}
    <path
      d={KEY_OUTLINE + RAIL + KEY_HOLE}
      fill="currentColor"
      fillRule="evenodd"
      stroke="none"
    />
  </g>
)

/** A piece of ring that starts in a hole and runs over a key: a round end in
 *  a round gap, so the ring turns down into the hole with no corner. */
const over = ([cx, cy]: Point, d: string, clip: string) => (
  <g clipPath={`url(#${clip})`}>
    <circle
      cx={cx}
      cy={cy}
      r="2.118"
      className="mc-keys-ground"
      stroke="none"
    />
    {cut(d, RING_GAP)}
    <circle cx={cx} cy={cy} r="1.176" fill="currentColor" stroke="none" />
    {ring(d)}
  </g>
)

/** Two `KeyIcon`s at 85% on one bold ring, cut 14.3 units from the centre so a
 *  badge's rim leaves a thin gap: an organization's signature. */
export function KeysIcon({ label, className, ...props }: IconProps) {
  const clip = useId().replace(/\W/g, '')
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
      {...(label
        ? { role: 'img', 'aria-label': label }
        : { 'aria-hidden': true })}
      className={cn('mc-icon', 'mc-keys', className)}
    >
      <g transform="translate(12 12) scale(0.85) translate(-9.568 -7.59)">
        <clipPath id={clip}>
          <circle cx="9.568" cy="7.59" r={14.3 / 0.85} />
        </clipPath>
        <g clipPath={`url(#${clip})`}>{ring(RING_WHOLE)}</g>
        {key(0.941, 'translate(-5.374 -6.223) rotate(10 18.055 5.945)')}
        {over(BACK_HOLE, RING_BACK, clip)}
        {key(1.765)}
        {over(FRONT_HOLE, RING_FRONT, clip)}
      </g>
    </svg>
  )
}
KeysIcon.displayName = 'KeysIcon'
KeysIcon.source = 'drawn here'
