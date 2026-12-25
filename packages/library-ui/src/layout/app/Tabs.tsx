import { useRef, useState, type ReactNode } from 'react'
import {
  Tab,
  TabList,
  TabPanel,
  Tabs as AriaTabs,
} from 'react-aria-components/Tabs'
import { cn } from '../../ground/cn.js'
import { SteadyText } from '../../ground/SteadyText.js'
import { NavCount, type NavLink } from '../chrome/Nav.js'
import { moreLabel, TabLinks, TabMore } from './TabLinks.js'
import { useOverflow, useTabIndicator } from '../chrome/indicator.js'

type Panel<V extends string> = {
  value: V
  label: string
  panel: ReactNode
  /** As `NavLink.count`. */
  count?: number
  /** As `NavLink.countLabel`. */
  countLabel?: string
}

type TabsProps<V extends string> = { label: string; className?: string } & (
  | {
      links: NavLink[]
      /** `secondary` for a bar of sub-views under a primary bar: smaller and
       *  tighter, a 2px marker, and no hairline of its own. */
      variant?: 'primary' | 'secondary'
      panels?: never
      value?: never
      defaultValue?: never
      onChange?: never
    }
  | {
      panels: readonly Panel<V>[]
      links?: never
      variant?: never
      value?: NoInfer<V>
      defaultValue?: NoInfer<V>
      onChange?: (value: NoInfer<V>) => void
    }
)

/** Views named under `label`, the current one marked by one bar that slides
 *  to it once hydrated. With `links`, a bar of links to other addresses,
 *  which renders whole on the server and needs no JS. With `panels`, a
 *  tablist over its panel in one framed region, the panel swapping in place
 *  and never changing the address: controlled with `value`, else not. Every
 *  panel stays mounted, so what is typed in one survives a switch. Once
 *  hydrated, the tabs that do not fit go into a trailing More menu, the
 *  current one always shown; before, the bar scrolls, its edges fading. A
 *  tab's `count` follows its label, heard as its `countLabel`. */
export function Tabs<V extends string>({
  label,
  className,
  links,
  variant,
  panels,
  value,
  defaultValue,
  onChange,
}: TabsProps<V>) {
  // Link mode's bar is TabLinks', which measures its own marker and overflow.
  const bar = useRef<HTMLDivElement>(null)
  const more = useRef<HTMLSpanElement>(null)
  const [own, setOwn] = useState(defaultValue ?? panels?.[0]?.value)
  const chosen = value ?? own
  const index = panels ? panels.findIndex((p) => p.value === chosen) : -1
  const shown = useOverflow(bar, more, panels?.length ?? 0, index)
  useTabIndicator(bar, `${chosen} ${shown ? [...shown].join() : ''}`)

  if (links) {
    return (
      <TabLinks
        label={label}
        links={links}
        className={cn(
          variant === 'secondary' && 'mc-tab-links-secondary',
          className,
        )}
      />
    )
  }
  const choose = (key: V) => {
    if (key === chosen) return
    if (value === undefined) setOwn(key)
    onChange?.(key)
  }
  return (
    <AriaTabs
      className={cn('mc-tabs', className)}
      selectedKey={chosen}
      onSelectionChange={(key) => choose(key as V)}
    >
      <div ref={bar} className="mc-tab-bar">
        <TabList aria-label={label} className="mc-tab-list">
          {panels.map(
            (p, i) =>
              (!shown || shown.has(i)) && (
                <Tab
                  key={p.value}
                  id={p.value}
                  className="mc-tab"
                  data-tab-index={i}
                >
                  <SteadyText>{p.label}</SteadyText>
                  <NavCount count={p.count} countLabel={p.countLabel} />
                </Tab>
              ),
          )}
        </TabList>
        <TabMore
          more={more}
          items={panels
            .filter((_, i) => shown && !shown.has(i))
            .map((p) => ({ id: p.value, label: moreLabel(p) }))}
          onAction={(key) => choose(key as V)}
        />
        <span className="mc-tab-indicator" aria-hidden="true" />
      </div>
      {panels.map((p) => (
        <TabPanel
          key={p.value}
          id={p.value}
          shouldForceMount
          className="mc-tab-panel"
        >
          {p.panel}
        </TabPanel>
      ))}
    </AriaTabs>
  )
}
