import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { cn } from '../../ground/cn.js'
import { Tabs } from './Tabs.js'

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
  try {
    const share = Number(localStorage.getItem(key) || NaN)
    return Number.isFinite(share) ? clamp(share * 100) : undefined
  } catch {
    return undefined
  }
}

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Blocked storage: the choice lasts the page.
  }
}

function recallPane(key: string): Pane | undefined {
  try {
    const pane = localStorage.getItem(key)
    return pane === 'start' || pane === 'end' ? pane : undefined
  } catch {
    return undefined
  }
}

/** Whether `el` is under 40rem wide; false on the server and before it is
 *  measured. A hidden element, 0 wide, keeps what it was. */
function useUnder40rem(box: HTMLElement | null) {
  const [under, setUnder] = useState(false)
  useEffect(() => {
    if (!box) return
    const observer = new ResizeObserver(([entry]) => {
      const width = entry!.contentRect.width
      const rem = parseFloat(
        getComputedStyle(document.documentElement).fontSize,
      )
      if (width) setUnder(width < 40 * rem)
    })
    observer.observe(box)
    return () => observer.disconnect()
  }, [box])
  return under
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
  // Each layout is its own box, so the one measured is whichever is drawn.
  const [self, setSelf] = useState<HTMLDivElement | null>(null)
  const under = useUnder40rem(self)
  const [pane, setPane] = useState<Pane>('start')
  const [lifted, setLifted] = useState(false)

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

  if (!alone && under && narrow === 'tabs' && endLabel !== undefined)
    return (
      <div ref={setSelf} className={cn('mc-split mc-split-tabbed', className)}>
        <Tabs
          label={`${startLabel} and ${endLabel}`}
          value={pane}
          onChange={(to) => {
            setPane(to)
            remember(`${storageKey}-narrow`, to)
          }}
          panels={[
            { value: 'start', label: startLabel, panel: start },
            { value: 'end', label: endLabel, panel: end },
          ]}
        />
      </div>
    )

  return (
    <div
      ref={setSelf}
      className={cn('mc-split', alone && 'mc-split-alone', className)}
    >
      <div
        className="mc-split-panes"
        style={{ '--mc-split-share': `${share}%` } as CSSProperties}
      >
        <section
          id={startId}
          aria-label={startLabel}
          tabIndex={0}
          className="mc-split-pane"
        >
          {start}
        </section>
        <div
          hidden={alone}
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
          <section aria-label={endLabel} tabIndex={0} className="mc-split-pane">
            {end}
          </section>
        )}
      </div>
    </div>
  )
}
