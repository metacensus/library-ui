import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type HTMLAttributes,
} from 'react'
import { cn } from '../ground/cn.js'
import { stillNow } from '../ground/still.js'

type EstimateHeadlineProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** What is measured, such as "RR". */
  measure: string
  estimate: number
  /** The interval's lower bound. */
  low: number
  /** The interval's upper bound. */
  high: number
  /** 64px, or 32px for `small`. */
  size?: 'large' | 'small'
  /** Decimal places shown. */
  digits?: number
  /** The interval's confidence level, in percent (95, not 0.95); unset, it reads "interval". */
  level?: number
  /** A BCP 47 tag for the numbers' separators. */
  locale?: string
  as?: 'p' | 'h2' | 'h3'
}

const DURATION = 900

/** A measure, its estimate and interval, "RR 2.58 (1.98–3.36)", in tabular
 *  figures; a negative bound reads "(-1.00 to -0.20)". Hydrated, figures below the fold count up once, the first time they
 *  scroll into view; those in view or above it, and any with motion stopped, show the final value. */
export function EstimateHeadline({
  measure,
  estimate,
  low,
  high,
  size = 'large',
  digits = 2,
  level,
  locale,
  as: Tag = 'p',
  className,
  ...props
}: EstimateHeadlineProps) {
  const numbers = useMemo(
    () =>
      new Intl.NumberFormat(locale, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }),
    [locale, digits],
  )
  /** Rounded first, and `+ 0` makes -0 a 0, so a value that rounds to nothing is written with no sign. */
  const fixed = (value: number) =>
    numbers.format(Math.round(value * 10 ** digits) / 10 ** digits + 0)
  const figures = (share: number) => {
    const [lo, hi] = [low * share, high * share].map((v) => fixed(v))
    return `${measure} ${fixed(estimate * share)} (${lo}${low < 0 || high < 0 ? ' to ' : '–'}${hi})`
  }
  const final = figures(1)
  const named = level === undefined ? 'interval' : `${level}% CI`
  const said = `${measure} ${fixed(estimate)}, ${named} ${fixed(low)} to ${fixed(high)}`

  const [element, setElement] = useState<HTMLElement | null>(null)
  const [progress, setProgress] = useState(1)
  const [counted, setCounted] = useState(false)

  useLayoutEffect(() => {
    if (!element || counted || stillNow()) return
    if (typeof IntersectionObserver === 'undefined') return
    // Figures in view or above it keep their value; those below the fold wait to count.
    if (element.getBoundingClientRect().top < innerHeight) setCounted(true)
    else setProgress(0)
  }, [element, counted])

  useEffect(() => {
    if (!element || counted || typeof IntersectionObserver === 'undefined')
      return
    let frame = 0
    const observer = new IntersectionObserver((entries) => {
      if (!entries[entries.length - 1]!.isIntersecting) return
      observer.disconnect()
      if (stillNow()) {
        setProgress(1)
        setCounted(true)
        return
      }
      const start = performance.now()
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / DURATION)
        if (t === 1 || stillNow()) {
          setProgress(1)
          setCounted(true)
          return
        }
        setProgress(1 - (1 - t) ** 3)
        frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [element, counted])

  return (
    <Tag
      ref={setElement}
      className={cn('mc-estimate', `mc-estimate-${size}`, className)}
      {...props}
    >
      <span className="mc-estimate-said">{said}</span>
      <span className="mc-estimate-figures" aria-hidden="true">
        <span className="mc-estimate-steady">{final}</span>
        <span>{progress === 1 ? final : figures(progress)}</span>
      </span>
    </Tag>
  )
}
