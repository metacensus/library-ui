import type { HTMLAttributes, ReactNode } from 'react'
import { Button } from '../input/Button.js'
import { cn } from '../ground/cn.js'
import type { LinkProps } from '../ground/link.js'

type NotFoundProps = Omit<HTMLAttributes<HTMLDivElement>, 'title'> & {
  homeHref?: string
  homeLinkProps?: LinkProps
  homeLabel?: ReactNode
  title?: ReactNode
  actions?: ReactNode
  children?: ReactNode
}

/** A route's not-found content. No "Go back": `history.back()` needs JS and
 *  fails on arrival from another site. */
export function NotFound({
  homeHref = '/',
  homeLinkProps,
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
        <Button {...homeLinkProps} href={homeHref}>
          {homeLabel}
        </Button>
        {actions}
      </div>
    </div>
  )
}
