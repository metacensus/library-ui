import { useSyncExternalStore, type ReactNode } from 'react'
import { cn } from '../../ground/cn.js'
import { RAIL_KEY } from '../../ground/app/display.js'
import { SteadyText } from '../../ground/SteadyText.js'
import { icon } from '../../glyphs/icons/icon.js'
import { IconButton } from '../../input/app/IconButton.js'
import { useHydrated } from '../../input/form.js'
import { Tooltip } from '../../input/app/Tooltip.js'
import { closeFold, FoldToggle, NavCount, type NavLink } from '../chrome/Nav.js'

/** A `NavLink` that can also carry an icon before its label. */
export type RailSection = NavLink & {
  /** Decoration before the label, such as a library icon or glyph; it draws
   *  in `currentColor`, so it takes the link's ink. Hidden from readers.
   *  Give every section an icon or none. */
  icon?: ReactNode
}

const ChevronDownIcon = icon('ChevronDownIcon', 'Lucide chevron-down', [
  'm6 9 6 6 6-6',
])
const PanelCloseIcon = icon('PanelCloseIcon', 'Lucide panel-left-close', [
  <rect key="r" width="18" height="18" x="3" y="3" rx="2" />,
  'M9 3v18',
  'm16 15-3-3 3-3',
])
const PanelOpenIcon = icon('PanelOpenIcon', 'Lucide panel-left-open', [
  <rect key="r" width="18" height="18" x="3" y="3" rx="2" />,
  'M9 3v18',
  'm14 9 3 3-3 3',
])

// The class on `<html>` is the truth: the head script set it from storage.
const COLLAPSED = 'mc-rail-collapsed'
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
const readCollapsed = () =>
  document.documentElement.classList.contains(COLLAPSED)
function writeCollapsed(collapsed: boolean) {
  document.documentElement.classList.toggle(COLLAPSED, collapsed)
  try {
    if (collapsed) localStorage.setItem(RAIL_KEY, 'collapsed')
    else localStorage.removeItem(RAIL_KEY)
  } catch {
    // Blocked storage: the choice lasts the page.
  }
  listeners.forEach((listener) => listener())
}

function SectionLink({
  section,
  named,
}: {
  section: RailSection
  /** Collapsed to its icon: its label is a Tooltip. */
  named: boolean
}) {
  const link = (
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
      <span className="mc-rail-label">
        <SteadyText>{section.label}</SteadyText>
      </span>
      <NavCount count={section.count} countLabel={section.countLabel} />
    </a>
  )
  return named ? (
    <Tooltip
      label={
        section.count === undefined
          ? section.label
          : `${section.label}, ${section.countLabel ?? section.count}`
      }
    >
      {link}
    </Tooltip>
  ) : (
    link
  )
}

/** An app's sections down the side; the app marks the `current` one, in the
 *  accent and bold over a tint with a bar at its start. `footerSections`,
 *  such as settings or an account, sit at the panel's end. On a narrow
 *  screen the sections fold under a toggle naming the current one, a
 *  checkbox and CSS as in `Nav`, their panel growing from it; once
 *  hydrated, following a link or Escape closes it. `collapsible`, where
 *  every section has an `icon`, adds a button at the rail's foot that
 *  narrows it to its icons, each label then a Tooltip; the choice is kept,
 *  and applied before first paint by `displayScript`. */
export function Rail({
  sections,
  footerSections,
  label = 'Sections',
  footer,
  collapsible,
  className,
}: {
  sections: RailSection[]
  footerSections?: RailSection[]
  label?: string
  footer?: ReactNode
  collapsible?: boolean
  className?: string
}) {
  const all = [...sections, ...(footerSections ?? [])]
  const folds = Boolean(collapsible) && all.every((s) => s.icon != null)
  const hydrated = useHydrated()
  const collapsed =
    useSyncExternalStore(subscribe, readCollapsed, () => false) && folds
  const current = all.find((section) => section.current)
  const list = (items: RailSection[], className: string) => (
    <ul role="list" className={className}>
      {items.map((section) => (
        <li key={section.href}>
          <SectionLink section={section} named={collapsed} />
        </li>
      ))}
    </ul>
  )
  return (
    <nav
      aria-label={label}
      className={cn('mc-rail', folds && 'mc-rail-collapsible', className)}
      onClick={closeFold}
    >
      <FoldToggle>
        {() => (
          <>
            {current ? (
              <>
                <span className="mc-visually-hidden">{`${label}: `}</span>
                {current.label}
              </>
            ) : (
              label
            )}
            <ChevronDownIcon className="mc-rail-chevron" />
          </>
        )}
      </FoldToggle>
      <div className="mc-rail-panel mc-grow">
        {list(sections, 'mc-rail-links')}
        {footerSections?.length
          ? list(footerSections, 'mc-rail-links mc-rail-end')
          : null}
        {footer && <div className="mc-rail-footer">{footer}</div>}
        {folds && hydrated && (
          <div className="mc-rail-collapse">
            <IconButton
              variant="text"
              icon={collapsed ? <PanelOpenIcon /> : <PanelCloseIcon />}
              label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={() => writeCollapsed(!collapsed)}
            />
          </div>
        )}
      </div>
    </nav>
  )
}
