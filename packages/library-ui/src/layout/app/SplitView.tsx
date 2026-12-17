import {
  useEffect,
  useId,
  useRef,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react'
import { cn } from '../../ground/cn.js'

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
  /** The start pane's share, clamped to 0.3..0.75. */
  defaultShare?: number
  className?: string
}

/** The start pane's share, in percent, stays in MIN..MAX. */
const MIN = 30
const MAX = 75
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

function remember(key: string, percent: number) {
  try {
    localStorage.setItem(key, String(percent / 100))
  } catch {
    // Blocked storage: the share lasts the page.
  }
}

/** Two named panes side by side, each scrolling on its own, the divider
 *  between them moved by pointer or keyboard. The server renders
 *  `defaultShare`; the share remembered under `storageKey` applies once
 *  hydrated. Under 40rem of its own width the panes stack. */
export function SplitView({
  start,
  end,
  startLabel,
  endLabel,
  storageKey,
  defaultShare = 0.5,
  className,
}: SplitViewProps) {
  const initial = clamp(defaultShare * 100)
  const [share, setShare] = useState(initial)
  /** A press: where it began, the share then, and the latest share it set. */
  const drag = useRef<{
    x: number
    moved: boolean
    from: number
    latest: number
  }>(undefined)
  const startId = useId()
  /** The panes take the share through the CSSOM, which `style-src 'self'`
   *  allows where a server-rendered `style` attribute is refused. */
  const panes = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    panes.current?.style.setProperty('--mc-split-share', `${share}%`)
  }, [share])

  useEffect(() => {
    setShare(recall(storageKey) ?? initial)
  }, [storageKey, initial])

  /** Shows the share; `store` also remembers it, which a drag defers to its
   *  end. */
  const move = (percent: number, store = true) => {
    const to = clamp(percent)
    setShare(to)
    if (store) remember(storageKey, to)
    return to
  }

  return (
    <div className={cn('mc-split', className)}>
      <div ref={panes} className="mc-split-panes">
        <section
          id={startId}
          aria-label={startLabel}
          tabIndex={0}
          className="mc-split-pane"
        >
          {start}
        </section>
        <div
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
            press.moved = true
            const box = e.currentTarget.parentElement!.getBoundingClientRect()
            press.latest = move(
              ((e.clientX - box.left) / box.width) * 100,
              false,
            )
          }}
          onPointerUp={() => {
            const press = drag.current
            if (press?.moved === false)
              move([MIN, initial, MAX].find((stop) => stop > share) ?? MIN)
            else if (press) remember(storageKey, press.latest)
            drag.current = undefined
          }}
          onPointerCancel={() => {
            if (drag.current) setShare(drag.current.from)
            drag.current = undefined
          }}
        />
        {endLabel === undefined ? (
          <div className="mc-split-pane">{end}</div>
        ) : (
          <section aria-label={endLabel} tabIndex={0} className="mc-split-pane">
            {end}
          </section>
        )}
      </div>
    </div>
  )
}
