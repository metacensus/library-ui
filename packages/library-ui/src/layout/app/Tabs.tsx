import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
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

type Panel<V extends string> = {
  value: V
  label: string
  panel: ReactNode
  /** A value line under the title. */
  detail?: string
  /** A 2px line beneath the tab: a share from 0 to 1 filled, or `true`
   *  running with no share. The tab is described as in progress. */
  progress?: number | true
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
      checked?: never
      onCheckedChange?: never
      checkLabel?: never
    }
  | {
      panels: readonly Panel<V>[]
      links?: never
      variant?: never
      value?: NoInfer<V>
      defaultValue?: NoInfer<V>
      onChange?: (value: NoInfer<V>) => void
      /** The views whose checkbox is checked. Giving `onCheckedChange` puts a
       *  checkbox on each tab's corner, shown on its tab's hover or focus and
       *  kept shown while checked. It sits outside the tablist, so checking
       *  one never chooses its tab. */
      checked?: readonly NoInfer<V>[]
      onCheckedChange?: (values: NoInfer<V>[]) => void
      /** Names a tab's checkbox; `Compare <label>` by default. */
      checkLabel?: (label: string) => string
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

/** A tab: its title over an optional value line, and its progress line. */
function TabBody({
  panel,
  describedBy,
  detailId,
}: {
  panel: Panel<string>
  describedBy: string
  detailId: string
}) {
  const { progress } = panel
  const share =
    typeof progress === 'number' ? Math.min(1, Math.max(0, progress)) : null
  return (
    <>
      <SteadyText>{panel.label}</SteadyText>
      {panel.detail && (
        <span id={detailId} className="mc-tab-detail" aria-hidden>
          {panel.detail}
        </span>
      )}
      {progress !== undefined && (
        <>
          <span className="mc-tab-progress" aria-hidden>
            <span
              className="mc-tab-progress-fill"
              data-running={share === null || undefined}
              style={
                share === null ? undefined : { inlineSize: `${share * 100}%` }
              }
            />
          </span>
          <span id={describedBy} hidden>
            {share === null
              ? 'In progress'
              : `In progress, ${Math.round(share * 100)}%`}
          </span>
        </>
      )}
    </>
  )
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
  checked,
  onCheckedChange,
  checkLabel = (name) => `Compare ${name}`,
}: TabsProps<V>) {
  const bar = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const ids = useId()
  const [hovered, setHovered] = useState<V | null>(null)
  const [focused, setFocused] = useState<V | null>(null)
  const [spots, setSpots] = useState<{ left: number; top: number }[]>([])
  const checkable = onCheckedChange !== undefined
  const shape = panels
    ?.map((p) => [p.value, p.label, p.detail].join('\n'))
    .join('\n\n')
  const [own, setOwn] = useState(defaultValue ?? panels?.[0]?.value)
  const chosen = value ?? own
  useCurrentInView(bar, links ? links.find((l) => l.current)?.href : chosen)

  // Each checkbox sits on its tab's corner, so it is placed from the tab.
  useLayoutEffect(() => {
    const el = list.current
    if (!checkable || !el) return
    const place = () => {
      const rtl = getComputedStyle(el).direction === 'rtl'
      const next = [...el.querySelectorAll<HTMLElement>('[role="tab"]')].map(
        (t) => ({
          left: rtl ? t.offsetLeft : t.offsetLeft + t.offsetWidth,
          top: t.offsetTop,
        }),
      )
      setSpots((was) =>
        was.length === next.length &&
        was.every((w, i) => w.left === next[i]?.left && w.top === next[i]?.top)
          ? was
          : next,
      )
    }
    place()
    const watch = new ResizeObserver(place)
    watch.observe(el)
    el.querySelectorAll('[role="tab"]').forEach((t) => watch.observe(t))
    return () => watch.disconnect()
  }, [checkable, shape])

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
      <div ref={bar} className="mc-tab-bar">
        <TabList ref={list} aria-label={label} className="mc-tab-list">
          {panels.map((p) => {
            const note = `${ids}-${p.value}-note`
            const line = `${ids}-${p.value}-detail`
            const track = (set: typeof setHovered) => (on: boolean) =>
              set((was) => (on ? p.value : was === p.value ? null : was))
            return (
              <Tab
                key={p.value}
                id={p.value}
                className="mc-tab"
                data-checkable={checkable || undefined}
                aria-describedby={
                  [p.detail && line, p.progress !== undefined && note]
                    .filter(Boolean)
                    .join(' ') || undefined
                }
                onHoverChange={track(setHovered)}
                onFocusChange={track(setFocused)}
              >
                <TabBody panel={p} detailId={line} describedBy={note} />
              </Tab>
            )
          })}
        </TabList>
        {checkable && (
          <div className="mc-tab-checks">
            {panels.map((p, i) => {
              const on = checked?.includes(p.value) ?? false
              return (
                <span
                  key={p.value}
                  className="mc-tab-check"
                  data-shown={
                    on ||
                    hovered === p.value ||
                    focused === p.value ||
                    undefined
                  }
                  style={spots[i]}
                >
                  <input
                    type="checkbox"
                    className="mc-choice-input"
                    aria-label={checkLabel(p.label)}
                    checked={on}
                    onChange={() =>
                      onCheckedChange(
                        on
                          ? (checked ?? []).filter((v) => v !== p.value)
                          : [...(checked ?? []), p.value],
                      )
                    }
                  />
                </span>
              )
            })}
          </div>
        )}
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
