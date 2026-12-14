import { useId, type HTMLAttributes, type ReactNode } from 'react'
import { cn } from '../ground/cn.js'
import type { Tone } from '../ground/tone.js'

type MeterProps = Omit<
  HTMLAttributes<HTMLDivElement>,
  'children' | 'role' | 'aria-label'
> &
  (
    | { label: ReactNode; 'aria-label'?: undefined }
    | { label?: undefined; 'aria-label': string }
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
 *  a threshold, drawn as a bar. Never a task's progress, which is a
 *  `Stepper`, and never a value that changes the page, which is a control. */
export function Meter({
  label,
  'aria-label': ariaLabel,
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
  return (
    <div className={cn('mc-meter', `mc-meter-${tone}`, className)} {...props}>
      <div className="mc-meter-head">
        {label !== undefined && (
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
        aria-labelledby={label !== undefined ? id : undefined}
        aria-label={ariaLabel}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuetext={text}
        className="mc-meter-track"
      >
        <span
          className="mc-meter-fill"
          style={{ inlineSize: `${share * 100}%` }}
        />
      </div>
    </div>
  )
}
