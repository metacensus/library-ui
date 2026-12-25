import { useId, type HTMLAttributes, type ReactNode } from 'react'
import { cn } from '../ground/cn.js'
import type { Tone } from '../ground/tone.js'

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
    /** Said and shown: "5 of 12 votes". Default: the share of the range as a
     *  whole percent, "42%". */
    valueText?: string
    /** Default `progress`. */
    tone?: Tone
  }

/** A value within a known range, such as a share of votes or progress toward
 *  a threshold, drawn as a bar. An ordered process is a `Stepper`, and a
 *  value that changes the page is a control. */
export function Meter({
  label,
  'aria-label': ariaLabel,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
  value,
  min = 0,
  max = 1,
  valueText,
  tone = 'progress',
  className,
  ...props
}: MeterProps) {
  const id = useId()
  if (!(Number.isFinite(min) && Number.isFinite(max) && max > min))
    throw new RangeError(`Meter max ${max} is not above its min ${min}`)
  if (!(value >= min && value <= max))
    throw new RangeError(`Meter value ${value} is not from ${min} to ${max}`)
  const share = (value - min) / (max - min)
  const text = valueText ?? `${Math.round(share * 100)}%`
  const labelled = label != null
  return (
    <div className={cn('mc-meter', `mc-meter-${tone}`, className)} {...props}>
      <div className="mc-meter-head">
        {labelled && (
          <span id={id} className="mc-meter-label">
            {label}
          </span>
        )}
        <span className="mc-meter-value" aria-hidden="true">
          {text}
        </span>
      </div>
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
    </div>
  )
}
