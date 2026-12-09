import { useId, type ReactNode } from 'react'
import { cn } from '../../ground/cn.js'
import { closeFold, type NavLink } from './Nav.js'

/** A `NavLink` that can also carry an icon before its label. */
export type RailSection = NavLink & {
  /** Decoration before the label, such as a library icon or glyph; it draws
   *  in `currentColor`, so it takes the link's ink. Hidden from readers.
   *  Give every section an icon or none. */
  icon?: ReactNode
}

/** An app's sections down the side; the app marks the `current` one.
 *  On a narrow screen they fold under a toggle, a checkbox and CSS as in `Nav`, and following a link closes it
 *  once hydrated. */
export function Rail({
  sections,
  label = 'Sections',
  footer,
  className,
}: {
  sections: RailSection[]
  label?: string
  footer?: ReactNode
  className?: string
}) {
  const id = useId()
  return (
    <nav
      aria-label={label}
      className={cn('mc-rail', className)}
      onClick={closeFold}
    >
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
                  section.current ? 'page' : section.linkProps?.['aria-current']
                }
              >
                {section.icon != null && section.icon !== false && (
                  <span className="mc-rail-icon" aria-hidden="true">
                    {section.icon}
                  </span>
                )}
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
