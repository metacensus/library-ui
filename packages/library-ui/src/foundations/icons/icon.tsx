import type { SVGProps } from 'react'
import { cn } from '../cn.js'

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & {
  /** Names the icon for a reader; without it the icon is decoration. */
  label?: string
}

/** Builds an icon from its paths: a 24-unit viewBox, no fill, a 2-wide
 *  `currentColor` stroke with round caps and joins, and class `mc-icon`, sized
 *  by `--mc-icon-size`. `source` credits where the drawing came from: a Lucide
 *  name (ISC, LICENSES/ISC.txt) or `drawn here`. */
export function icon(source: string, paths: readonly string[]) {
  function Icon({ label, className, ...props }: IconProps) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        {...(label === undefined
          ? { 'aria-hidden': true }
          : { role: 'img', 'aria-label': label })}
        {...props}
        className={cn('mc-icon', className)}
      >
        {paths.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
    )
  }
  return Object.assign(Icon, { source })
}
