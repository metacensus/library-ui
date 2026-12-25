import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { cn } from '../../ground/cn.js'
import { useArrival } from '../../motion/arrival.js'
import { ChevronRightIcon } from '../../glyphs/icons/ChevronRightIcon.js'

type Plot = { width: number; height: number }

/** The least a hit area measures along each side, in px. */
const HIT = 24

/** Room for the axes' labels around the plot, in px. */
const MARGIN = { top: 24, right: 24, bottom: 48, left: 48 }

/** The index a key moves to from `i`, of `count` marks; none for any other key. */
const STEP: Record<string, (i: number, count: number) => number> = {
  ArrowLeft: (i) => i - 1,
  ArrowUp: (i) => i - 1,
  ArrowRight: (i) => i + 1,
  ArrowDown: (i) => i + 1,
  Home: () => 0,
  End: (_, count) => count - 1,
}

type Marks = {
  words: readonly string[]
  stop: number
  active: number | undefined
  show: (index: number) => void
  move: (from: number, key: string) => boolean
  place: (index: number, mark: SVGGElement | null) => void
}

const Frame = createContext<Marks | null>(null)

/**
 * A chart sized to its container, one tab stop whose arrow keys move between
 * its `ChartMark`s. The active mark's words show in a callout at the mark, the
 * others dimmed; `hint` shows under the chart while it has keyboard focus.
 * `table`, the same data, sits in a `<details>` that opens with no JS and
 * prints open: give it a `mc-table`. The marks come in one after another the
 * first time the chart scrolls into view. On the server it draws at
 * `initialWidth`, scaled to its box; hydrated, it redraws at its container's
 * width. `children` draws the plot, inside `margin`, in an SVG the plot's
 * size that its parts may draw outside.
 */
export function ChartFrame({
  label,
  height,
  margin,
  marks,
  table,
  legend,
  tableLabel = 'Show the data as a table',
  hint = 'Arrow keys move between marks',
  initialWidth = 640,
  minPlotWidth = 0,
  className,
  children,
}: {
  label: string
  height: number
  margin?: Partial<typeof MARGIN>
  marks: readonly string[]
  table: ReactNode
  legend?: ReactNode
  tableLabel?: string
  hint?: string
  initialWidth?: number
  /** The least the plot measures, in px: a narrower box scrolls its container. */
  minPlotWidth?: number
  className?: string
  children: (plot: Plot) => ReactNode
}) {
  const [figure, setFigure] = useState<HTMLElement | null>(null)
  const placed = useRef<(SVGGElement | null)[]>([])
  const [width, setWidth] = useState(initialWidth)
  const [active, setActive] = useState<number>()
  const [stop, setStop] = useState(0)
  const [spot, setSpot] = useState<{ x: number; y: number }>()
  const arrival = useArrival(figure)
  const [settled, setSettled] = useState(false)
  const hintId = useId()

  useEffect(() => {
    if (!figure) return
    // A hidden box measures 0: the chart keeps its last width.
    const observer = new ResizeObserver(([entry]) => {
      const { width } = entry!.contentRect
      if (width > 0) setWidth(width)
    })
    observer.observe(figure)
    return () => observer.disconnect()
  }, [figure])

  useEffect(() => {
    const count = placed.current.filter(Boolean).length
    if (process.env.NODE_ENV !== 'production' && count !== marks.length)
      console.warn(
        `ChartFrame "${label}" draws ${count} ChartMarks for ${marks.length} marks.`,
      )
  })

  // Once the marks have come in, a redraw shows them at once.
  useEffect(() => {
    if (arrival !== 'in' || settled || !figure) return
    let live = true
    void Promise.allSettled(
      figure.getAnimations({ subtree: true }).map((a) => a.finished),
    ).then(() => live && setSettled(true))
    return () => {
      live = false
    }
  }, [arrival, settled, figure])

  // The active mark, held among the marks when they shrink.
  const current =
    active === undefined || marks.length === 0
      ? undefined
      : Math.min(active, marks.length - 1)

  // The callout sits at the top centre of the active mark's hit area, where
  // the SVG's scale draws it.
  useLayoutEffect(() => {
    const hit = current === undefined ? null : placed.current[current]
    const box = hit?.querySelector('.mc-chart-hit')?.getBoundingClientRect()
    const frame = hit?.closest('.mc-chart-plot')?.getBoundingClientRect()
    setSpot(
      box &&
        frame && {
          x: Math.round(box.left + box.width / 2 - frame.left),
          y: Math.round(box.top - frame.top),
        },
    )
  }, [current, width, height])

  const at = { ...MARGIN, ...margin }
  const least = at.left + at.right + minPlotWidth
  const drawn = Math.max(width, least)
  const plot = {
    width: Math.max(0, drawn - at.left - at.right),
    height: height - at.top - at.bottom,
  }
  const frame: Marks = {
    words: marks,
    stop: Math.min(stop, Math.max(0, marks.length - 1)),
    active: current,
    show: (index) => {
      setActive(index)
      setStop(index)
    },
    move: (from, key) => {
      const to = STEP[key]?.(from, marks.length)
      if (to === undefined) return false
      placed.current[Math.max(0, Math.min(to, marks.length - 1))]?.focus()
      return true
    },
    place: (index, mark) => {
      placed.current[index] = mark
    },
  }

  // The stagger's count is set from script, the only time marks arrive, so
  // the server's markup holds no style attribute.
  useLayoutEffect(() => {
    figure?.style.setProperty(
      '--mc-chart-count',
      String(Math.max(1, marks.length)),
    )
  }, [figure, marks.length])

  return (
    <figure
      ref={setFigure}
      className={cn('mc-chart-frame', className)}
      data-arrival={arrival}
      data-settled={settled ? '' : undefined}
    >
      {legend}
      <div className="mc-chart-plot">
        <svg
          role="group"
          aria-label={label}
          aria-describedby={hintId}
          width={drawn}
          height={height}
          viewBox={`0 0 ${drawn} ${height}`}
          data-scrolls={minPlotWidth > 0 ? '' : undefined}
          data-active={current === undefined ? undefined : ''}
          onPointerLeave={(event) => {
            if (!event.currentTarget.contains(document.activeElement))
              setActive(undefined)
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node))
              setActive(undefined)
          }}
        >
          <desc id={hintId}>{hint}</desc>
          <svg
            x={at.left}
            y={at.top}
            width={plot.width}
            height={plot.height}
            overflow="visible"
          >
            <Frame.Provider value={frame}>{children(plot)}</Frame.Provider>
          </svg>
        </svg>
        {current !== undefined && spot && (
          <div
            className="mc-chart-callout"
            aria-hidden="true"
            style={{ translate: `${spot.x}px ${spot.y}px` }}
          >
            <span className="mc-chart-callout-box">{marks[current]}</span>
          </div>
        )}
      </div>
      <p className="mc-chart-hint" aria-hidden="true">
        {hint}
      </p>
      <details className="mc-chart-table">
        <summary className="mc-button mc-button-text">
          <ChevronRightIcon className="mc-chart-table-chevron" />
          {tableLabel}
        </summary>
        {table}
      </details>
    </figure>
  )
}

/**
 * One focusable mark of its `ChartFrame`, named by the frame's `marks[index]`:
 * `hit`, grown to at least 24px each way about its centre, takes the pointer
 * and draws the hover fill and focus ring behind `children`.
 */
export function ChartMark({
  index,
  hit,
  children,
}: {
  index: number
  hit: { x: number; y: number; width: number; height: number }
  children: ReactNode
}) {
  const frame = useContext(Frame)
  if (!frame) throw new Error('A ChartMark is drawn inside a ChartFrame.')
  const width = Math.max(HIT, hit.width)
  const height = Math.max(HIT, hit.height)
  return (
    <g
      ref={(mark) => frame.place(index, mark)}
      className="mc-chart-mark"
      role="img"
      aria-label={frame.words[index]}
      data-active={index === frame.active ? '' : undefined}
      style={{ '--mc-i': index } as CSSProperties}
      tabIndex={index === frame.stop ? 0 : -1}
      onFocus={() => frame.show(index)}
      onPointerEnter={() => frame.show(index)}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return
        if (frame.move(index, event.key)) event.preventDefault()
      }}
    >
      <rect
        className="mc-chart-hit"
        x={hit.x - (width - hit.width) / 2}
        y={hit.y - (height - hit.height) / 2}
        width={width}
        height={height}
      />
      {children}
    </g>
  )
}
