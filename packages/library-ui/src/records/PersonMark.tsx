import type { HTMLAttributes } from 'react'
import { cn } from '../ground/cn.js'

type PersonMarkProps = Omit<
  HTMLAttributes<HTMLSpanElement>,
  'children' | 'role'
> & {
  /** Its accessible name, and the source of its initials. */
  name: string
  /** A photo URL, drawn over the initials as a background, so a failed load
   *  draws nothing and leaves them. */
  image?: string
  /** 'compact' 1.25rem, 'default' 2rem, 'large' 3rem. */
  size?: 'compact' | 'default' | 'large'
}

/** `url` as a CSS string, its quote, backslash and line breaks escaped. */
const cssUrl = (url: string) =>
  `url("${url.replace(/["\\\n\r\f]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `)}")`

/** The first letter of the first and of the last word of a name, splitting on
 *  spaces and dots: 'Ada B. Lovelace' is 'AL', 'Plato' is 'P'. */
const initials = (name: string) => {
  const words = name.split(/[\s.]+/).filter(Boolean)
  return [words[0], words.length > 1 ? words.at(-1) : undefined]
    .map((word) => (word ? [...word][0] : ''))
    .join('')
}

/** A person, compactly: their photo, or their initials where there is none.
 *  On its own it says the name; beside a visible name, pass `aria-hidden` so
 *  the name is read once. */
export function PersonMark({
  name,
  image,
  size = 'default',
  className,
  ...props
}: PersonMarkProps) {
  return (
    <span
      role="img"
      aria-label={name}
      data-size={size}
      className={cn('mc-person-mark', className)}
      {...props}
    >
      {initials(name)}
      {image && (
        <span
          className="mc-person-mark-photo"
          style={{ backgroundImage: cssUrl(image) }}
        />
      )}
    </span>
  )
}
