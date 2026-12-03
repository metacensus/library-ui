import { useId, type ReactNode } from 'react'
import { cn } from '../../foundations/cn.js'
import { SteadyText } from '../../foundations/SteadyText.js'
import type { NavLink } from './Nav.js'

/** An app's sections down the side; the app marks the `current` one. On a
 *  narrow screen they fold under a toggle, a checkbox and CSS as in `Nav`. */
export function Rail({
  sections,
  label = 'Sections',
  footer,
  className,
}: {
  sections: NavLink[]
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
                href={section.href}
                aria-current={section.current ? 'true' : undefined}
              >
                <SteadyText>{section.label}</SteadyText>
              </a>
            </li>
          ))}
        </ul>
        {footer && <div className="mc-rail-footer">{footer}</div>}
      </div>
    </nav>
  )
}
