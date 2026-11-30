import type { HTMLAttributes, ReactNode } from 'react'
import { Button } from './Button.js'
import { cn } from './cn.js'

type NotFoundProps = Omit<HTMLAttributes<HTMLDivElement>, 'title'> & {
  homeHref?: string
  homeLabel?: ReactNode
  title?: ReactNode
  /** Extra links after the home link, usually `Button`s. */
  actions?: ReactNode
  children?: ReactNode
}

/** A route's not-found content: an `<h1>`, a message and a link home. It draws
 *  no landmark, so it goes inside the host's layout, and the host sets the
 *  404 status. No "Go back": `history.back()` needs JS and fails on arrival
 *  from another site. */
export function NotFound({
  homeHref = '/',
  homeLabel = 'Go to the home page',
  title = 'Page not found',
  actions,
  children = 'This page does not exist, or it has moved.',
  className,
  ...props
}: NotFoundProps) {
  return (
    <div className={cn('mc-not-found', className)} {...props}>
      <h1 className="mc-not-found-title">{title}</h1>
      {children}
      <div className="mc-not-found-actions">
        <Button href={homeHref}>{homeLabel}</Button>
        {actions}
      </div>
    </div>
  )
}
