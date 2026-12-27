import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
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
import { usePressableStyle } from '../../ground/app/pressable.js'
import { usePreview } from '../../containers/app/Preview.js'

type Panel<V extends string> = {
  value: V
  label: string
  panel: ReactNode
  detail?: string
  /** 0 to 1 filled, or true while running with no share; a value that is
   *  not a number shows as running. */
  progress?: number | true
  /** Previews from the tab on hover or keyboard focus, as `Preview` does, and
   *  describes it while open. */
  preview?: string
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
      checked?: never
      onCheckedChange?: never
      checkLabel?: never
      start?: never
      end?: never
      fill?: never
    }
  | ({
      panels: readonly Panel<V>[]
      links?: never
      variant?: never
      value?: NoInfer<V>
      defaultValue?: NoInfer<V>
      onChange?: (value: NoInfer<V>) => void
      /** Drawn in the bar's row before the tablist and outside it, at its
       *  content's width; it holds its place while the tabs overflow. */
      start?: ReactNode
      /** As `start`, after the tablist. */
      end?: ReactNode
      /** Fills its container's height, which must be definite: the bar keeps
       *  its own and the chosen panel takes the rest, scrolling itself. */
      fill?: boolean
    } & (
      | {
          /** The views whose checkbox is checked. Given with
           *  `onCheckedChange`, it puts a checkbox on each tab's corner. */
          checked: readonly NoInfer<V>[]
          onCheckedChange: (values: NoInfer<V>[]) => void
          /** Names a tab's checkbox; `Compare <label>` by default. */
          checkLabel?: (label: string) => string
        }
      | { checked?: never; onCheckedChange?: never; checkLabel?: never }
    ))
)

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
    typeof progress === 'number' && Number.isFinite(progress)
      ? Math.min(1, Math.max(0, progress))
      : null
  return (
    <>
      <SteadyText>{panel.label}</SteadyText>
      <NavCount count={panel.count} countLabel={panel.countLabel} />
      {panel.detail && (
        <span id={detailId} className="mc-tab-detail" aria-hidden>
          {panel.detail}
        </span>
      )}
      {progress !== undefined && (
        <>
          <span className="mc-tab-progress" aria-hidden>
            {share === null ? (
              <span className="mc-tab-progress-fill" data-running />
            ) : (
              <progress
                className="mc-tab-progress-fill"
                max={100}
                value={share * 100}
              />
            )}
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

/** Whether `node` draws anything: `cond && <X />` may give `false`. */
const drawn = (node: ReactNode) =>
  node != null && typeof node !== 'boolean' && node !== ''

type Typed = KeyboardEvent<Element> & { continuePropagation: () => void }

/** A tab that previews `preview`. Its panel renders in the tab's children,
 *  which React Aria draws for real, and its layer portals into `slot`, beside
 *  the tablist, so the panel never joins the tab's name. The popup attributes
 *  stay off the tab, whose `aria-controls` names its own panel. */
function PreviewTab({
  preview,
  slot,
  describedBy,
  children,
  ...tab
}: ComponentProps<typeof Tab> & {
  preview: string
  slot: HTMLElement | null
  describedBy: string | undefined
  children: ReactNode
}) {
  const { trigger, describes, panel, layer } = usePreview(preview)
  const { ref, onKeyDown, onKeyUp, ...on } = trigger
  for (const popup of ['aria-haspopup', 'aria-expanded', 'aria-controls'])
    delete on[popup as keyof typeof on]
  // React carries the panel's keys up through its portal, and React Aria
  // stops a tab's keys unless told on, which the tablist's arrows need.
  const own = (handle?: (e: KeyboardEvent<Element>) => void) => (e: Typed) => {
    e.continuePropagation()
    if (e.target === e.currentTarget) handle?.(e)
  }
  // TabProps types no key handlers, but useTab hands a tab's to useKeyboard.
  const keys = { onKeyDown: own(onKeyDown), onKeyUp: own(onKeyUp) }
  return (
    <>
      <Tab
        {...tab}
        {...on}
        ref={ref}
        aria-describedby={
          [describedBy, describes].filter(Boolean).join(' ') || undefined
        }
        {...keys}
      >
        {children}
        {panel}
      </Tab>
      {slot && createPortal(layer, slot)}
    </>
  )
}

/** Views named under `label`, the current one marked by one bar that slides
 *  to it once hydrated. With `links`, a bar of links to other addresses,
 *  which renders whole on the server and needs no JS. With `panels`, a
 *  tablist over its panel in one framed region, the panel swapping in place
 *  and never changing the address: controlled with `value`, else not. Every
 *  panel stays mounted, so what is typed in one survives a switch. Once
 *  hydrated, the tabs that do not fit go into a trailing More menu, the
 *  current one always shown; before, the bar scrolls, its edges fading. A
 *  tab's `count` follows its label, heard as its `countLabel`. In panel mode
 *  the root holds the bar's row, then the panels; the row holds `start`, the
 *  bar and `end`. */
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
  start,
  end,
  fill,
}: TabsProps<V>) {
  usePressableStyle()
  // Link mode's bar is TabLinks', which measures its own marker and overflow.
  const bar = useRef<HTMLDivElement>(null)
  const more = useRef<HTMLSpanElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const ids = useId()
  const [hovered, setHovered] = useState<V | null>(null)
  const [focused, setFocused] = useState<V | null>(null)
  const [spots, setSpots] = useState<
    Record<number, { left: number; top: number }>
  >({})
  const [slot, setSlot] = useState<HTMLSpanElement | null>(null)
  const check = checked ? { checked, onCheckedChange } : undefined
  const shape = panels?.map((p) => p.value).join('\n')
  const [own, setOwn] = useState(defaultValue ?? panels?.[0]?.value)
  const chosen = value ?? own
  const index = panels ? panels.findIndex((p) => p.value === chosen) : -1
  const shown = useOverflow(bar, more, panels?.length ?? 0, index)
  const fit = shown ? [...shown].join() : ''
  useTabIndicator(bar, `${chosen} ${fit}`)

  useLayoutEffect(() => {
    const el = list.current
    if (!check || !el) return
    const place = () => {
      const rtl = getComputedStyle(el).direction === 'rtl'
      // A tab under More has no box, so it has no spot.
      const next = Object.fromEntries(
        [...el.querySelectorAll<HTMLElement>('[role="tab"]')].map((t) => [
          Number(t.dataset.tabIndex),
          {
            left: rtl ? t.offsetLeft : t.offsetLeft + t.offsetWidth,
            top: t.offsetTop,
          },
        ]),
      )
      setSpots((was) =>
        JSON.stringify(was) === JSON.stringify(next) ? was : next,
      )
    }
    place()
    const watch = new ResizeObserver(place)
    watch.observe(el)
    el.querySelectorAll('[role="tab"]').forEach((t) => watch.observe(t))
    return () => watch.disconnect()
  }, [!check, shape, fit])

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
      data-fill={fill || undefined}
      selectedKey={chosen}
      onSelectionChange={(key) => choose(key as V)}
    >
      <div className="mc-tab-row">
        {drawn(start) && <div className="mc-tab-start">{start}</div>}
        <div ref={bar} className="mc-tab-bar">
          <TabList ref={list} aria-label={label} className="mc-tab-list">
            {panels.map((p, i) => {
              if (shown && !shown.has(i)) return null
              const note = `${ids}-${i}-note`
              const line = `${ids}-${i}-detail`
              const track = (set: typeof setHovered) => (on: boolean) =>
                set((was) => (on ? p.value : was === p.value ? null : was))
              const props = {
                id: p.value,
                className: 'mc-tab',
                'data-tab-index': i,
                'data-checkable': check && true,
                onHoverChange: track(setHovered),
                onFocusChange: track(setFocused),
              }
              const describedBy =
                [p.detail && line, p.progress !== undefined && note]
                  .filter(Boolean)
                  .join(' ') || undefined
              const body = (
                <TabBody panel={p} detailId={line} describedBy={note} />
              )
              return p.preview ? (
                <PreviewTab
                  key={p.value}
                  {...props}
                  preview={p.preview}
                  slot={slot}
                  describedBy={describedBy}
                >
                  {body}
                </PreviewTab>
              ) : (
                <Tab key={p.value} {...props} aria-describedby={describedBy}>
                  {body}
                </Tab>
              )
            })}
          </TabList>
          <TabMore
            more={more}
            items={panels
              .filter((_, i) => shown && !shown.has(i))
              .map((p) => ({ id: p.value, label: moreLabel(p) }))}
            onAction={(key) => choose(key as V)}
          />
          <span className="mc-tab-indicator" aria-hidden="true" />
          {panels.some((p) => p.preview) && <span ref={setSlot} />}
          {check && (
            <div className="mc-tab-checks">
              {panels.map((p, i) => {
                const on = check.checked.includes(p.value)
                if (!spots[i] && shown && !shown.has(i)) return null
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
                        check.onCheckedChange(
                          on
                            ? check.checked.filter((v) => v !== p.value)
                            : [...check.checked, p.value],
                        )
                      }
                    />
                  </span>
                )
              })}
            </div>
          )}
        </div>
        {drawn(end) && <div className="mc-tab-end">{end}</div>}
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
