import { useId, type ReactNode } from 'react'
import { cn } from '../../ground/cn.js'
import type { LinkProps } from '../../ground/link.js'
import type { NavLink } from './Nav.js'

/** An app's sections down the side; the app marks the `current` one.
 *  A section's `linkProps` are a client router's, for it to route the click. On a
 *  narrow screen they fold under a toggle, a checkbox and CSS as in `Nav`. */
export function Rail({
  sections,
  label = 'Sections',
  footer,
  className,
}: {
  sections: (NavLink & { linkProps?: LinkProps })[]
  label?: string
  footer?: ReactNode
  className?: string
}) {
  const id = useId()
  return (
    <nav aria-label={label} className={cn('mc-rail', className)}>
      <input id={id} type="checkbox" className="mc-nav-toggle" />
      <label htmlFor={id} className="mc-nav-menu">
        {label}
      </label>
      <div className="mc-rail-panel">
        <ul role="list" className="mc-rail-links">
          {sections.map((section) => (
            <li key={section.href}>
              <a
                {...section.linkProps}
                href={section.href}
                aria-current={
                  section.current ? 'true' : section.linkProps?.['aria-current']
                }
              >
                {section.label}
              </a>
            </li>
          ))}
        </ul>
        {footer && <div className="mc-rail-footer">{footer}</div>}
      </div>
    </nav>
  )
}
