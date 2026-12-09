import { useId, type MouseEvent } from 'react'
import { cn } from '../../ground/cn.js'
import type { LinkProps } from '../../ground/link.js'
import { SteadyText } from '../../ground/SteadyText.js'

export type NavLink = {
  href: string
  label: string
  current?: boolean
  linkProps?: LinkProps
}

/** Closes a folded Nav or Rail when one of its links is followed in this tab,
 *  as the page load after a plain link does. A click with a modifier, which
 *  opens another tab or window, leaves the fold as it was. */
export function closeFold(event: MouseEvent<HTMLElement>) {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return
  if (!(event.target as Element).closest('a')) return
  const toggle = event.currentTarget.querySelector<HTMLInputElement>(
    ':scope > .mc-nav-toggle',
  )
  if (toggle) toggle.checked = false
}

/** Links in a row; on a narrow screen a Menu button opens them. The disclosure
 *  is a checkbox and CSS, so it works without JS. */
export function Nav({
  links,
  label = 'Main',
  className,
}: {
  links: NavLink[]
  label?: string
  className?: string
}) {
  const id = useId()
  return (
    <nav
      aria-label={label}
      className={cn('mc-nav', className)}
      onClick={closeFold}
    >
      <input id={id} type="checkbox" className="mc-nav-toggle" />
      <label htmlFor={id} className="mc-nav-menu">
        Menu
      </label>
      <ul role="list" className="mc-nav-links">
        {links.map((link) => (
          <li key={link.href}>
            <a
              {...link.linkProps}
              href={link.href}
              aria-current={
                link.current ? 'page' : link.linkProps?.['aria-current']
              }
            >
              <SteadyText>{link.label}</SteadyText>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
