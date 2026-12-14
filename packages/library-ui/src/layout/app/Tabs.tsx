import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Tab,
  TabList,
  TabPanel,
  Tabs as AriaTabs,
} from 'react-aria-components/Tabs'
import { cn } from '../../ground/cn.js'
import { SteadyText } from '../../ground/SteadyText.js'
import type { NavLink } from '../chrome/Nav.js'
import { TabLinks } from '../chrome/TabLinks.js'
import { usePressableStyle } from '../../ground/app/pressable.js'

type Panel<V extends string> = { value: V; label: string; panel: ReactNode }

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

/** Scrolls `bar` along until its current link or chosen tab is in view. */
function useCurrentInView(bar: { current: HTMLElement | null }, at: unknown) {
  useEffect(() => {
    const tab = bar.current?.querySelector(
      '[aria-current="page"], [aria-selected="true"]',
    )
    if (!bar.current || !tab) return
    const outer = bar.current.getBoundingClientRect()
    const inner = tab.getBoundingClientRect()
    bar.current.scrollLeft +=
      Math.min(0, inner.left - outer.left) +
      Math.max(0, inner.right - outer.right)
  }, [bar, at])
}

/** Views named under `label`. With `links`, a bar of links to other addresses,
 *  which renders whole on the server and needs no JS. With `panels`, a
 *  tablist over a framed panel that swaps in place, never changing the
 *  address: controlled with `value`, else not. Every panel stays mounted, so
 *  what is typed in one survives a switch. */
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
  usePressableStyle()
  const bar = useRef<HTMLDivElement>(null)
  const [own, setOwn] = useState(defaultValue ?? panels?.[0]?.value)
  const chosen = value ?? own
  useCurrentInView(bar, links ? links.find((l) => l.current)?.href : chosen)

  if (links) {
    return (
      <TabLinks
        ref={bar}
        label={label}
        links={links}
        className={cn(
          variant === 'secondary' && 'mc-tab-links-secondary',
          className,
        )}
      />
    )
  }
  return (
    <AriaTabs
      className={cn('mc-tabs', className)}
      selectedKey={chosen}
      onSelectionChange={(key) => {
        if (key === chosen) return
        if (value === undefined) setOwn(key as V)
        onChange?.(key as V)
      }}
    >
      <TabList ref={bar} aria-label={label} className="mc-tab-list">
        {panels.map((p) => (
          <Tab key={p.value} id={p.value} className="mc-tab">
            <SteadyText>{p.label}</SteadyText>
          </Tab>
        ))}
      </TabList>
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
