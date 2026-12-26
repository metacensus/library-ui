import { useState } from 'react'
import { cn } from '../ground/cn.js'
import { Swap } from './Swap.js'

type OdometerProps = {
  value: number
  format?: Intl.NumberFormatOptions
  /** The locale it formats in, the same on the server and in the browser. */
  locale?: string
  className?: string
}

const digit = (char: string | undefined) => !!char && /\p{Nd}/u.test(char)

/** A number whose changed digits roll to their new value: up when it rose,
 *  down when it fell. Each place keeps its column, in tabular figures; a
 *  separator, or a new leading place, fades. It is read as the formatted
 *  number, once. */
export function Odometer({
  value,
  format,
  locale = 'en',
  className,
}: OdometerProps) {
  const text = new Intl.NumberFormat(locale, format).format(value)
  const [last, setLast] = useState({
    value,
    text,
    before: null as string | null,
    rose: true,
  })
  if (text !== last.text)
    setLast({ value, text, before: last.text, rose: value > last.value })

  const chars = [...text]
  const before = last.before === null ? null : [...last.before]
  return (
    <span className={cn('mc-odometer mc-numeric', className)}>
      <span className="mc-visually-hidden">{text}</span>
      <span className="mc-odometer-row" aria-hidden="true">
        {chars.map((char, i) => {
          // Places count from the right, so each keeps its cell.
          const place = chars.length - 1 - i
          const was = before?.[before.length - 1 - place]
          const rolls = digit(char) && (was === undefined || digit(was))
          return (
            <Swap
              key={place}
              value={char}
              effect={rolls ? (last.rose ? 'up' : 'down') : 'fade'}
              className={
                before && was === undefined ? 'mc-odometer-new' : undefined
              }
            >
              {char}
            </Swap>
          )
        })}
      </span>
    </span>
  )
}
