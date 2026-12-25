import type { HTMLAttributes, ReactNode } from 'react'
import { Button } from '../input/Button.js'
import { cn } from '../ground/cn.js'
import type { LinkProps } from '../ground/link.js'

type NotFoundProps = Omit<HTMLAttributes<HTMLDivElement>, 'title'> & {
  homeHref?: string
  homeLinkProps?: LinkProps
  homeLabel?: ReactNode
  title?: ReactNode
  /** 1 by default; 2 only where the page's h1 is elsewhere. */
  level?: 1 | 2
  /** A drawn icon from library-ui, shown at 2rem in the neutral ink. */
  glyph?: ReactNode
  /** More ways on, after the home link: `variant="text"` Buttons. */
  actions?: ReactNode
  children?: ReactNode
}

/** A route's not-found content, on the view states' structure: a glyph, the
 *  title, the body, then the home link and `actions`. No "Go back":
 *  `history.back()` needs JS and fails on arrival from another site. */
export function NotFound({
  homeHref = '/',
  homeLinkProps,
  homeLabel = 'Go to the home page',
  title = 'Page not found',
  level = 1,
  glyph,
  actions,
  children = 'This page does not exist, or it has moved.',
  className,
  ...props
}: NotFoundProps) {
  const Heading = `h${level}` as const
  return (
    <div
      className={cn('mc-view-state mc-not-found', className)}
      data-state="not-found"
      {...props}
    >
      {glyph && <span className="mc-view-state-glyph">{glyph}</span>}
      <Heading className="mc-view-state-title mc-type-display">{title}</Heading>
      <div className="mc-view-state-body">{children}</div>
      <div className="mc-view-state-actions">
        <Button {...homeLinkProps} href={homeHref}>
          {homeLabel}
        </Button>
        {actions}
      </div>
    </div>
  )
}
