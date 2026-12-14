import type { HTMLAttributes } from 'react'
import { cn } from '../ground/cn.js'

type ProseProps = HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'article' | 'section'
  /** `compact` 0.875rem, `default` 1rem, `large` 1.25rem. */
  size?: 'compact' | 'default' | 'large'
}

/**
 * Long-form text: it styles its descendants' headings, paragraphs, lists,
 * tables, quotes and citations by element, to the type scale and a 68ch
 * measure. Children are React, or rendered HTML through the caller's own
 * `dangerouslySetInnerHTML`. The class `mc-prose` alone, on an Astro page's
 * element, gives the same look.
 */
export function Prose({
  as: Tag = 'div',
  size = 'default',
  className,
  ...props
}: ProseProps) {
  return (
    <Tag
      className={cn(
        'mc-prose',
        size !== 'default' && `mc-prose-${size}`,
        className,
      )}
      {...props}
    />
  )
}
