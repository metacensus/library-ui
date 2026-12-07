import type { SVGProps } from 'react'
import { cn } from '../../ground/cn.js'

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & {
  /** Names the icon for a reader; without it the icon is decoration. */
  label?: string
}

/** `source` credits the drawing, in the format the README's Icons section gives. */
export function icon(name: string, source: string, paths: readonly string[]) {
  function Icon({ label, className, ...props }: IconProps) {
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
        className={cn('mc-icon', className)}
      >
        {paths.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </svg>
    )
  }
  return Object.assign(Icon, { displayName: name, source })
}
