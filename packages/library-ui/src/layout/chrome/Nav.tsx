import {
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { cn } from '../../ground/cn.js'
import type { LinkProps } from '../../ground/link.js'
import { SteadyText } from '../../ground/SteadyText.js'
import { CloseIcon } from '../../glyphs/icons/CloseIcon.js'
import { icon } from '../../glyphs/icons/icon.js'
import { Swap } from '../../motion/Swap.js'

export type NavLink = {
  href: string
  label: string
  current?: boolean
  /** A real, current count of what waits on the reader behind the link, such
   *  as the next steps in a section: Tabs and Rail draw it after the label,
   *  and Nav leaves it out. */
  count?: number
  /** The count's accessible name, "3 next steps"; the bare number without it. */
  countLabel?: string
  linkProps?: LinkProps
}

const MenuIcon = icon('MenuIcon', 'Lucide menu', [
  'M4 6h16',
  'M4 12h16',
  'M4 18h16',
])

/** A link's count: a pill after its label, heard as `countLabel`. Internal. */
export function NavCount({
  count,
  countLabel,
}: Pick<NavLink, 'count' | 'countLabel'>) {
  if (count === undefined) return null
  return (
    <>
      <span className="mc-nav-count mc-numeric" aria-hidden="true">
        {count}
      </span>
      <span className="mc-visually-hidden">{`, ${countLabel ?? count}`}</span>
    </>
  )
}

/** A client router routes a link without a page load, so nothing else closes
 *  the fold; a click it leaves to the browser (a modifier) keeps it open. */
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

/** A fold's toggle, a checkbox and its label, so the fold opens with no JS;
 *  `children` draws the label, open or not, which is known once hydrated.
 *  Escape then closes the fold and returns focus to the toggle. Internal:
 *  Nav and Rail. */
export function FoldToggle({
  children,
}: {
  children: (open: boolean) => ReactNode
}) {
  const id = useId()
  const toggle = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const el = toggle.current!
    const root = el.parentElement!
    const sync = () => setOpen(el.checked)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !el.checked) return
      el.checked = false
      sync()
      el.focus()
    }
    // A link followed closes the fold by setting `checked`, which fires nothing.
    const onClick = () => queueMicrotask(sync)
    el.addEventListener('change', sync)
    root.addEventListener('keydown', onKey)
    root.addEventListener('click', onClick)
    return () => {
      el.removeEventListener('change', sync)
      root.removeEventListener('keydown', onKey)
      root.removeEventListener('click', onClick)
    }
  }, [])
  return (
    <>
      <input ref={toggle} id={id} type="checkbox" className="mc-nav-toggle" />
      <label htmlFor={id} className="mc-nav-menu">
        {children(open)}
      </label>
    </>
  )
}

/** Links in a row, the current one in the accent over a bar; on a narrow
 *  screen a Menu button opens them in a panel that grows from it, in rows a
 *  thumb hits. The disclosure is a checkbox and CSS, so it works without JS;
 *  once hydrated, the button reads Close while it is open, and following a
 *  link or Escape closes it. */
export function Nav({
  links,
  label = 'Main',
  className,
}: {
  links: NavLink[]
  label?: string
  className?: string
}) {
  return (
    <nav
      aria-label={label}
      className={cn('mc-nav', className)}
      onClick={closeFold}
    >
      <FoldToggle>
        {(open) => (
          <>
            <Swap value={open ? 'open' : 'closed'} effect="blur">
              {open ? <CloseIcon /> : <MenuIcon />}
            </Swap>
            {open ? 'Close' : 'Menu'}
          </>
        )}
      </FoldToggle>
      <ul role="list" className="mc-nav-links mc-grow">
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
