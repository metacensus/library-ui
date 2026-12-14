import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type HTMLAttributes,
} from 'react'
import { cn } from '../ground/cn.js'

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
  /** A BCP 47 tag for the numbers' separators. */
  locale?: string
  as?: 'p' | 'h2' | 'h3'
}

const DURATION = 900

// `displayScript` sets `still` from the OS's setting unless the reader chose otherwise.
const stopped = () => document.documentElement.classList.contains('still')

/** A measure, its estimate and 95% interval, "RR 2.58 (1.98–3.36)", in tabular
 *  figures. Hydrated, the figures count up once, the first time they scroll
 *  into view; with motion stopped they show the final value. */
export function EstimateHeadline({
  measure,
  estimate,
  low,
  high,
  size = 'large',
  digits = 2,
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
  const figures = (share: number) =>
    `${measure} ${numbers.format(estimate * share)} (${numbers.format(low * share)}–${numbers.format(high * share)})`
  const final = figures(1)
  const said = `${measure} ${numbers.format(estimate)}, 95% CI ${numbers.format(low)} to ${numbers.format(high)}`

  const [element, setElement] = useState<HTMLElement | null>(null)
  const [progress, setProgress] = useState(1)
  const [counted, setCounted] = useState(false)

  useLayoutEffect(() => {
    if (!element || counted || stopped()) return
    if (typeof IntersectionObserver === 'undefined') return
    // Figures already above the view show their final value.
    if (element.getBoundingClientRect().bottom < 0) setCounted(true)
    else setProgress(0)
  }, [element, counted])

  useEffect(() => {
    if (!element || counted || typeof IntersectionObserver === 'undefined')
      return
    let frame = 0
    const observer = new IntersectionObserver((entries) => {
      if (!entries[entries.length - 1]!.isIntersecting) return
      observer.disconnect()
      if (stopped()) {
        setProgress(1)
        setCounted(true)
        return
      }
      const start = performance.now()
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / DURATION)
        if (t === 1 || stopped()) {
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
