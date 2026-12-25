import type { ReactNode } from 'react'
import { cn } from '../../ground/cn.js'
import type { NavLink } from '../chrome/Nav.js'
import { TabLinks } from './TabLinks.js'

/** The `rail` beside the current section: its own `links`, a secondary bar
 *  that sticks to the section's top, then its content as the page's `main`.
 *  The tiers run Rail, the section's links, then the page's PageHeader. */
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
          <TabLinks
            label={label}
            links={links}
            className="mc-tab-links-secondary mc-section-links"
          />
        )}
        <main className="mc-section-content">{children}</main>
      </div>
    </div>
  )
}
