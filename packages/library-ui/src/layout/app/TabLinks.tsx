import { useRef, type RefObject } from 'react'
import { cn } from '../../ground/cn.js'
import { SteadyText } from '../../ground/SteadyText.js'
import { Menu } from '../../containers/app/Menu.js'
import { useOverflow, useTabIndicator } from '../chrome/indicator.js'
import { NavCount, type NavLink } from '../chrome/Nav.js'

/** A bar's overflow: a More menu of the items that do not fit. While every
 *  item fits it stays laid out, hidden and inert, so the bar can measure it.
 *  Internal: TabLinks and Tabs. */
export function TabMore({
  more,
  items,
  onAction,
}: {
  more: RefObject<HTMLSpanElement | null>
  items: { id: string; label: string }[]
  onAction: (id: string) => void
}) {
  const idle = items.length === 0
  return (
    <span
      ref={more}
      className="mc-tab-more"
      data-probe={idle || undefined}
      inert={idle}
    >
      <Menu
        trigger="More"
        variant="text"
        align="end"
        items={idle ? [{ id: '', label: '' }] : items}
        onAction={onAction}
      />
    </span>
  )
}

/** A More item's words: the label, and its count as it is heard. Internal. */
export const moreLabel = ({
  label,
  count,
  countLabel,
}: Pick<NavLink, 'label' | 'count' | 'countLabel'>) =>
  count === undefined ? label : `${label}, ${countLabel ?? count}`

/** A bar of links to other addresses under `label`, the current one marked
 *  `aria-current="page"` and, once hydrated, by one marker that slides to it;
 *  the links that do not fit go into a More menu, the current one always
 *  shown. Link-mode Tabs, and SectionShell's links. Internal. */
export function TabLinks({
  label,
  links,
  className,
}: {
  label: string
  links: NavLink[]
  className?: string
}) {
  const bar = useRef<HTMLElement>(null)
  const more = useRef<HTMLSpanElement>(null)
  const current = links.findIndex((link) => link.current)
  const shown = useOverflow(bar, more, links.length, current)
  useTabIndicator(bar, `${current} ${shown ? [...shown].join() : ''}`)
  return (
    <nav ref={bar} aria-label={label} className={cn('mc-tab-links', className)}>
      {links.map((link, i) => (
        <a
          key={link.href}
          {...link.linkProps}
          href={link.href}
          hidden={shown ? !shown.has(i) : undefined}
          data-tab-index={i}
          aria-current={
            link.current ? 'page' : link.linkProps?.['aria-current']
          }
        >
          <SteadyText>{link.label}</SteadyText>
          <NavCount count={link.count} countLabel={link.countLabel} />
        </a>
      ))}
      <TabMore
        more={more}
        items={links
          .filter((_, i) => shown && !shown.has(i))
          .map((link) => ({ id: link.href, label: moreLabel(link) }))}
        // The hidden link itself is followed, so a router's handler runs.
        onAction={(href) =>
          [...(bar.current?.querySelectorAll('a') ?? [])]
            .find((a) => a.getAttribute('href') === href)
            ?.click()
        }
      />
      <span className="mc-tab-indicator" aria-hidden="true" />
    </nav>
  )
}
