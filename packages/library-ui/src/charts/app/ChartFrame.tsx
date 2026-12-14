import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { cn } from '../../ground/cn.js'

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
  show: (index: number) => void
  move: (from: number, key: string) => boolean
  place: (index: number, mark: SVGGElement | null) => void
}

const Frame = createContext<Marks | null>(null)

/**
 * A chart sized to its container, one tab stop whose arrow keys move between
 * its `ChartMark`s, with each mark's words in a readout under it and `table`,
 * the same data, in a `<details>` that opens with no JS and prints open. On the server it draws at `initialWidth`,
 * scaled to its box; hydrated, it redraws at its container's width. `children`
 * draws the plot, inside `margin`, in an SVG the plot's size that its parts
 * may draw outside.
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
  const figure = useRef<HTMLElement>(null)
  const placed = useRef<(SVGGElement | null)[]>([])
  const [width, setWidth] = useState(initialWidth)
  const [active, setActive] = useState<number>()
  const hintId = useId()

  useEffect(() => {
    // A hidden box measures 0: the chart keeps its last width.
    const observer = new ResizeObserver(([entry]) => {
      const { width } = entry!.contentRect
      if (width > 0) setWidth(width)
    })
    observer.observe(figure.current!)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const count = placed.current.filter(Boolean).length
    if (process.env.NODE_ENV !== 'production' && count !== marks.length)
      console.warn(
        `ChartFrame "${label}" draws ${count} ChartMarks for ${marks.length} marks.`,
      )
  })

  // The active mark, held among the marks when they shrink.
  const current =
    active === undefined || marks.length === 0
      ? undefined
      : Math.min(active, marks.length - 1)
  const at = { ...MARGIN, ...margin }
  const least = at.left + at.right + minPlotWidth
  const drawn = Math.max(width, least)
  const plot = {
    width: Math.max(0, drawn - at.left - at.right),
    height: height - at.top - at.bottom,
  }
  const frame: Marks = {
    words: marks,
    stop: current ?? 0,
    show: setActive,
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

  return (
    <figure ref={figure} className={cn('mc-chart-frame', className)}>
      {legend}
      <svg
        role="group"
        aria-label={label}
        aria-describedby={hintId}
        width={drawn}
        height={height}
        viewBox={`0 0 ${drawn} ${height}`}
        style={minPlotWidth > 0 ? { minWidth: least } : undefined}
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
      <p className="mc-chart-readout" aria-hidden="true">
        {current === undefined ? hint : marks[current]}
      </p>
      <details className="mc-chart-table">
        <summary>{tableLabel}</summary>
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
