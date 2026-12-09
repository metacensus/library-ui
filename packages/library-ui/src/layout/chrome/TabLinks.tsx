import type { Ref } from 'react'
import { cn } from '../../ground/cn.js'
import type { LinkProps } from '../../ground/link.js'
import { SteadyText } from '../../ground/SteadyText.js'
import type { NavLink } from './Nav.js'

/** A bar of links to other addresses under `label`, the current one marked
 *  `aria-current="page"`: link-mode Tabs, and SectionShell's links. Internal. */
export function TabLinks({
  label,
  links,
  className,
  ref,
}: {
  label: string
  links: (NavLink & { linkProps?: LinkProps })[]
  className?: string
  ref?: Ref<HTMLElement>
}) {
  return (
    <nav ref={ref} aria-label={label} className={cn('mc-tab-links', className)}>
      {links.map((link) => (
        <a
          key={link.href}
          {...link.linkProps}
          href={link.href}
          aria-current={
            link.current ? 'page' : link.linkProps?.['aria-current']
          }
        >
          <SteadyText>{link.label}</SteadyText>
        </a>
      ))}
    </nav>
  )
}
