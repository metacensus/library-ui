import type { ReactNode } from 'react'
import { MetaCensusLockup } from '../../glyphs/marks/Marks.js'
import { cn } from '../../ground/cn.js'
import type { LinkProps } from '../../ground/link.js'

/** The lockup, then the consumer's `nav` and `actions`. */
export function Header({
  homeHref = '/',
  homeLinkProps,
  nav,
  actions,
  className,
}: {
  homeHref?: string
  homeLinkProps?: LinkProps
  nav?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <header className={cn('mc-header', className)}>
      <a {...homeLinkProps} href={homeHref} className="mc-header-home">
        <MetaCensusLockup />
      </a>
      {nav && <div className="mc-header-nav">{nav}</div>}
      {actions && <div className="mc-header-actions">{actions}</div>}
    </header>
  )
}
