import type { ReactNode } from 'react'
import { cn } from '../../foundations/cn.js'
import type { NavLink } from './Nav.js'
import { TabLinks } from './TabLinks.js'

/** The `rail` beside the current section: its own `links`, then its content
 *  as the page's `main`. */
export function SectionShell({
  rail,
  links,
  label = 'Section',
  children,
  className,
}: {
  rail: ReactNode
  links?: NavLink[]
  label?: string
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('mc-shell', className)}>
      {rail}
      <div className="mc-section">
        {links && links.length > 0 && (
          <TabLinks label={label} links={links} className="mc-section-links" />
        )}
        <main className="mc-section-content">{children}</main>
      </div>
    </div>
  )
}
