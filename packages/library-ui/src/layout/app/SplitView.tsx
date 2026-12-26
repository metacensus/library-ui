import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { cn } from '../../ground/cn.js'
import { SteadyText } from '../../ground/SteadyText.js'
import { store, stored } from '../../ground/still.js'
import { useTabIndicator } from '../chrome/indicator.js'

type SplitViewProps = {
  start: ReactNode
  end: ReactNode
  /** Names the start pane's region, and the divider. */
  startLabel: string
  /** Names the end pane's region. Without it the end pane is no region and no
   *  stop, for an end that holds named panes of its own, a SplitView's. */
  endLabel?: string
  /** Where the share is remembered: one key per layout. */
  storageKey: string
  /** The start pane's share, clamped to 0.3..0.75; a double-click on the
   *  divider returns to it. */
  defaultShare?: number
  /** Under 40rem of its own width: `tabs` (the default) shows one pane at a
   *  time under panel-mode Tabs named by the two labels, the choice kept under
   *  `${storageKey}-narrow`, where `endLabel` is given and `end` is not null;
   *  `stack` stacks the panes in two rows. */
  narrow?: 'tabs' | 'stack'
  className?: string
}

type Pane = 'start' | 'end'

/** The start pane's share, in percent, stays in MIN..MAX. */
const MIN = 30
const MAX = 75
/** How long a click waits for the press that makes it a double-click, in ms. */
const DOUBLE = 300
/** Pixels a press may travel and still be a click. */
const SLOP = 3

const clamp = (percent: number) =>
  Math.min(MAX, Math.max(MIN, Math.round(percent)))

function recall(key: string) {
  const share = Number(stored(key) || NaN)
  return Number.isFinite(share) ? clamp(share * 100) : undefined
}

function remember(key: string, value: string) {
  store(key, value)
}

function recallPane(key: string): Pane | undefined {
  const pane = stored(key)
  return pane === 'start' || pane === 'end' ? pane : undefined
}

/** Whether `el` is under 40rem wide, measured before paint; false on the
 *  server. A hidden element, 0 wide, keeps what it was. */
function useUnder40rem(box: HTMLElement | null) {
  const [under, setUnder] = useState(false)
  useLayoutEffect(() => {
    if (!box) return
    const measure = (width: number) => {
      const rem = parseFloat(
        getComputedStyle(document.documentElement).fontSize,
      )
      if (width) setUnder(width < 40 * rem)
    }
    measure(box.getBoundingClientRect().width)
    const observer = new ResizeObserver(([entry]) =>
      measure(entry!.contentRect.width),
    )
    observer.observe(box)
    return () => observer.disconnect()
  }, [box])
  return under
}

/** The two panes' tabs under 40rem: a tablist drawn as panel-mode Tabs',
 *  its marker sliding, arrows, Home and End moving and choosing. */
function PaneTabs({
  label,
  labels,
  ids,
  chosen,
  choose,
}: {
  label: string
  labels: Record<Pane, string>
  ids: Record<Pane, string>
  chosen: Pane
  choose: (pane: Pane) => void
}) {
  const bar = useRef<HTMLDivElement>(null)
  useTabIndicator(bar, chosen)
  const order: Pane[] = ['start', 'end']
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const to = (
      {
        ArrowLeft: 'start',
        ArrowRight: 'end',
        Home: 'start',
        End: 'end',
      } as Record<string, Pane>
    )[e.key]
    if (!to) return
    e.preventDefault()
    choose(to)
    bar.current
      ?.querySelector<HTMLElement>(`[data-tab-index="${order.indexOf(to)}"]`)
      ?.focus()
  }
  return (
    <div ref={bar} className="mc-tab-bar mc-split-tabs">
      <div
        role="tablist"
        aria-label={label}
        className="mc-tab-list"
        onKeyDown={onKeyDown}
      >
        {order.map((p, i) => (
          <button
            key={p}
            type="button"
            role="tab"
            id={`${ids[p]}-tab`}
            aria-selected={p === chosen}
            aria-controls={ids[p]}
            tabIndex={p === chosen ? 0 : -1}
            data-selected={p === chosen ? '' : undefined}
            data-tab-index={i}
            className="mc-tab"
            onClick={() => choose(p)}
          >
            <SteadyText>{labels[p]}</SteadyText>
          </button>
        ))}
      </div>
      <span className="mc-tab-indicator" aria-hidden="true" />
    </div>
  )
}

/** Two named panes side by side, each scrolling on its own, the divider
 *  between them moved by pointer or keyboard: a 2.75rem target round a line
 *  and its grip, lifted while dragged, and reset by a double-click. The
 *  server renders `defaultShare`; the share remembered under `storageKey`
 *  applies once hydrated. Under 40rem of its own width the panes become
 *  Tabs once hydrated, or with `narrow="stack"`, and before hydration,
 *  stack. With `end` null the start pane fills it alone. */
export function SplitView({
  start,
  end,
  startLabel,
  endLabel,
  storageKey,
  defaultShare = 0.5,
  narrow = 'tabs',
  className,
}: SplitViewProps) {
  const initial = clamp(defaultShare * 100)
  const [share, setShare] = useState(initial)
  /** A click's step, waiting out the double-click that would reset. */
  const step = useRef<ReturnType<typeof setTimeout>>(undefined)
  /** A press: where it began, the share then, and the latest share it set. */
  const drag = useRef<{
    x: number
    moved: boolean
    from: number
    latest: number
  }>(undefined)
  const startId = useId()
  const endId = useId()
  const [self, setSelf] = useState<HTMLDivElement | null>(null)
  const under = useUnder40rem(self)
  const [pane, setPane] = useState<Pane>('start')
  const [lifted, setLifted] = useState(false)
  /** The panes take the share through the CSSOM, which `style-src 'self'`
   *  allows where a server-rendered `style` attribute is refused. */
  const panes = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    panes.current?.style.setProperty('--mc-split-share', `${share}%`)
  }, [share])

  useEffect(() => {
    setShare(recall(storageKey) ?? initial)
    setPane(recallPane(`${storageKey}-narrow`) ?? 'start')
  }, [storageKey, initial])
  useEffect(() => () => clearTimeout(step.current), [])

  /** A drag holds the page's cursor and selection until it ends. */
  const lift = (on: boolean) => {
    setLifted(on)
    document.documentElement.classList.toggle('mc-split-dragging', on)
  }

  /** Shows the share; `store` also remembers it, which a drag defers to its
   *  end. */
  const move = (percent: number, store = true) => {
    const to = clamp(percent)
    setShare(to)
    if (store) remember(storageKey, String(to / 100))
    return to
  }

  const alone = end === null || end === undefined

  // Under 40rem the panes keep their places; tabs choose which one shows.
  const tabbed = !alone && under && narrow === 'tabs' && endLabel !== undefined
  const paneOf = (p: Pane, id: string, label: string) =>
    tabbed
      ? {
          id,
          role: 'tabpanel',
          'aria-labelledby': `${id}-tab`,
          hidden: pane !== p,
        }
      : { id, 'aria-label': label }

  return (
    <div
      ref={setSelf}
      className={cn(
        'mc-split',
        alone && 'mc-split-alone',
        tabbed && 'mc-split-tabbed',
        className,
      )}
    >
      {tabbed && (
        <PaneTabs
          label={`${startLabel} and ${endLabel}`}
          labels={{ start: startLabel, end: endLabel }}
          ids={{ start: startId, end: endId }}
          chosen={pane}
          choose={(to) => {
            setPane(to)
            remember(`${storageKey}-narrow`, to)
          }}
        />
      )}
      <div ref={panes} className="mc-split-panes">
        <section
          {...paneOf('start', startId, startLabel)}
          tabIndex={0}
          className="mc-split-pane"
        >
          {start}
        </section>
        <div
          hidden={alone || tabbed}
          role="separator"
          aria-orientation="vertical"
          aria-label={startLabel}
          aria-controls={startId}
          aria-valuenow={share}
          aria-valuemin={MIN}
          aria-valuemax={MAX}
          tabIndex={0}
          className="mc-split-divider"
          onKeyDown={(e) => {
            const step = e.shiftKey ? 10 : 2
            const to = (
              {
                ArrowLeft: share - step,
                ArrowRight: share + step,
                Home: MIN,
                End: MAX,
                Enter: initial,
              } as Record<string, number>
            )[e.key]
            if (to === undefined) return
            e.preventDefault()
            move(to)
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return
            e.preventDefault()
            e.currentTarget.focus()
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = {
              x: e.clientX,
              moved: false,
              from: share,
              latest: share,
            }
          }}
          onPointerMove={(e) => {
            const press = drag.current
            if (!press) return
            if (!press.moved && Math.abs(e.clientX - press.x) < SLOP) return
            if (!press.moved) lift(true)
            press.moved = true
            const box = e.currentTarget.parentElement!.getBoundingClientRect()
            press.latest = move(
              ((e.clientX - box.left) / box.width) * 100,
              false,
            )
          }}
          onPointerUp={() => {
            const press = drag.current
            // A click steps once no second press makes it a double-click,
            // which resets: the step would move the divider from under it.
            if (press?.moved === false) {
              const pending = step.current
              clearTimeout(pending)
              step.current = undefined
              if (pending) move(initial)
              else
                step.current = setTimeout(() => {
                  step.current = undefined
                  move([MIN, initial, MAX].find((stop) => stop > share) ?? MIN)
                }, DOUBLE)
            } else if (press?.moved)
              remember(storageKey, String(press.latest / 100))
            drag.current = undefined
            lift(false)
          }}
          onPointerCancel={() => {
            if (drag.current) setShare(drag.current.from)
            drag.current = undefined
            lift(false)
          }}
        >
          <span
            className="mc-split-grip mc-lift"
            data-lifted={lifted ? '' : undefined}
          />
        </div>
        {endLabel === undefined || alone ? (
          <div hidden={alone} className="mc-split-pane">
            {end}
          </div>
        ) : (
          <section
            {...paneOf('end', endId, endLabel)}
            tabIndex={0}
            className="mc-split-pane"
          >
            {end}
          </section>
        )}
      </div>
    </div>
  )
}
