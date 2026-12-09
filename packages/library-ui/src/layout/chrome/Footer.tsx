import type { ReactNode } from 'react'
import { MetaCensusLockup } from '../../glyphs/marks/Marks.js'
import { cn } from '../../ground/cn.js'

/** The brand (the linked lockup unless `brand` is given, in which case the consumer owns the link) and `tagline`, then the consumer's link columns as `children`, then `line`, one line of the consumer's own across the foot, such as a licence. */
export function Footer({
  homeHref = '/',
  brand,
  tagline,
  children,
  line,
  className,
}: {
  homeHref?: string
  brand?: ReactNode
  tagline?: ReactNode
  children?: ReactNode
  line?: ReactNode
  className?: string
}) {
  return (
    <footer className={cn('mc-footer', className)}>
      <div className="mc-footer-brand">
        {brand ?? (
          <a href={homeHref}>
            <MetaCensusLockup />
          </a>
        )}
        {tagline && <p className="mc-footer-tagline">{tagline}</p>}
      </div>
      {children && <div className="mc-footer-columns">{children}</div>}
      {line && <p className="mc-footer-line">{line}</p>}
    </footer>
  )
}
