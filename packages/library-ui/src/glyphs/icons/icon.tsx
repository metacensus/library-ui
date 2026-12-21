import { Fragment, useId, type ReactElement, type SVGProps } from 'react'
import { cn } from '../../ground/cn.js'

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & {
  /** Names the icon for a reader; without it the icon is decoration. */
  label?: string
}

type Paths = readonly (string | ReactElement)[]

/** `source` credits the drawing, in the format the README's Icons section gives.
 *  `base` is a class the icon always carries, for a rule of the icon's own.
 *  A drawing that refers to its own parts, a clip path, is a function of an id
 *  its icon makes unique on the page. */
export function icon(
  name: string,
  source: string,
  drawing: Paths | ((id: string) => Paths),
  base?: string,
) {
  function Icon({ label, className, ...props }: IconProps) {
    const id = useId().replace(/\W/g, '')
    const paths = typeof drawing === 'function' ? drawing(id) : drawing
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
        className={cn('mc-icon', base, className)}
      >
        {paths.map((d, i) =>
          typeof d === 'string' ? (
            <path key={i} d={d} />
          ) : (
            <Fragment key={i}>{d}</Fragment>
          ),
        )}
      </svg>
    )
  }
  return Object.assign(Icon, { displayName: name, source })
}
