import { useId, type HTMLAttributes, type ReactNode } from 'react'
import { cn } from '../ground/cn.js'
import type { Tone } from '../ground/tone.js'
import { CheckIcon } from '../glyphs/icons/CheckIcon.js'
import { Odometer } from '../motion/Odometer.js'
import { formatCount } from '../ground/count.js'

type MeterProps = Omit<
  HTMLAttributes<HTMLDivElement>,
  'children' | 'role' | 'aria-label'
> &
  (
    | { label: Exclude<ReactNode, null | undefined>; 'aria-label'?: undefined }
    | { label?: null; 'aria-label': string }
  ) & {
    value: number
    /** Default 0. */
    min?: number
    /** Default 1. `max > min`, and `value` within them, else a `RangeError`. */
    max?: number
    /** Said and shown: "5 of 12 votes". Default: with a `goal`, "3 of 5
     *  needed", else the share of the range as a whole percent, "42%", its
     *  number rolling as it changes. */
    valueText?: string
    /** A real threshold the value must reach, such as a quorum, within the
     *  range: a tick at its place, and a check after the value once reached.
     *  Never a target set to urge. */
    goal?: number
    /** The word after "3 of 5" with a `goal`. */
    neededLabel?: string
    /** Default `progress`. */
    tone?: Tone
  }

const PERCENT = { style: 'percent' } as const

/** A value within a known range, such as a share of votes or progress toward
 *  a threshold, drawn as a bar; its fill and goal tick are `<progress>`
 *  elements, which take their width with no inline style for a strict CSP to
 *  refuse. An ordered process is a `Stepper`, and a value that changes the
 *  page is a control. */
export function Meter({
  label,
  'aria-label': ariaLabel,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
  value,
  min = 0,
  max = 1,
  valueText,
  goal,
  neededLabel = 'needed',
  tone = 'progress',
  className,
  ...props
}: MeterProps) {
  const id = useId()
  if (!(Number.isFinite(min) && Number.isFinite(max) && max > min))
    throw new RangeError(`Meter max ${max} is not above its min ${min}`)
  if (!(value >= min && value <= max))
    throw new RangeError(`Meter value ${value} is not from ${min} to ${max}`)
  if (goal !== undefined && !(goal >= min && goal <= max))
    throw new RangeError(`Meter goal ${goal} is not from ${min} to ${max}`)
  const share = (value - min) / (max - min)
  const reached = goal !== undefined && value >= goal
  const text =
    valueText ??
    (goal === undefined
      ? `${Math.round(share * 100)}%`
      : `${formatCount(value)} of ${formatCount(goal)} ${neededLabel}`)
  const shown =
    valueText ??
    (goal === undefined ? (
      <Odometer value={Math.round(share * 100) / 100} format={PERCENT} />
    ) : (
      <>
        <Odometer value={value} /> of {formatCount(goal)} {neededLabel}
      </>
    ))
  const labelled = label != null
  return (
    <div className={cn('mc-meter', `mc-meter-${tone}`, className)} {...props}>
      <div className="mc-meter-head">
        {labelled && (
          <span id={id} className="mc-meter-label">
            {label}
          </span>
        )}
        <span className="mc-meter-value mc-numeric" aria-hidden="true">
          {shown}
          {reached && <CheckIcon />}
        </span>
      </div>
      <div className="mc-meter-bar">
        <div
          role="meter"
          aria-labelledby={
            [labelled && id, labelledBy].filter(Boolean).join(' ') || undefined
          }
          aria-label={ariaLabel}
          aria-describedby={describedBy}
          aria-valuenow={value}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuetext={text}
          className="mc-meter-track"
        >
          <progress
            className="mc-meter-fill"
            value={share}
            max={1}
            aria-hidden="true"
          />
        </div>
        {goal !== undefined && (
          <progress
            className="mc-meter-goal"
            data-reached={reached || undefined}
            value={(goal - min) / (max - min)}
            max={1}
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  )
}
