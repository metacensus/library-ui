import type { ReactNode } from 'react'
import { cn } from '../../foundations/cn.js'
import { SteadyText } from '../../foundations/SteadyText.js'
import type { NavLink } from './Nav.js'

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
          <nav aria-label={label} className="mc-section-links">
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                aria-current={link.current ? 'page' : undefined}
              >
                <SteadyText>{link.label}</SteadyText>
              </a>
            ))}
          </nav>
        )}
        <main className="mc-section-content">{children}</main>
      </div>
    </div>
  )
}
