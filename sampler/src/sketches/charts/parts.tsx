// Candidate chart primitives for library-ui, sketched with no chart
// dependency: scales, a frame, an axis, marks, a legend and keyboard focus
// over marks. Proposal only: nothing here is exported from library-ui.
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'

// ---------------------------------------------------------------- Scales

export type Scale = ((v: number) => number) & {
  ticks: () => number[]
  domain: [number, number]
}

/** A linear map from `domain` to `range`, with round ticks. */
export function scaleLinear(
  domain: [number, number],
  range: [number, number],
): Scale {
  const [d0, d1] = domain
  const [r0, r1] = range
  const f = ((v: number) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0)) as Scale
  f.domain = domain
  f.ticks = () => {
    const span = d1 - d0
    const step = 10 ** Math.floor(Math.log10(span / 4))
    const nice = [1, 2, 5, 10].map((m) => m * step).find((s) => span / s <= 6)!
    const out: number[] = []
    for (let t = Math.ceil(d0 / nice) * nice; t <= d1 + 1e-9; t += nice)
      out.push(Math.round(t * 1e6) / 1e6)
    return out
  }
  return f
}

/** A log map, for ratios: 0.5 and 2 sit the same distance from 1. */
export function scaleLog(
  domain: [number, number],
  range: [number, number],
): Scale {
  const inner = scaleLinear([Math.log(domain[0]), Math.log(domain[1])], range)
  const f = ((v: number) => inner(Math.log(v))) as Scale
  f.domain = domain
  f.ticks = () =>
    [0.25, 0.5, 1, 2, 4, 8, 16].filter(
      (t) => t >= domain[0] - 1e-9 && t <= domain[1] + 1e-9,
    )
  return f
}

// ---------------------------------------------------------------- Frame

export type Size = { width: number; height: number }
export type Margin = {
  top: number
  right: number
  bottom: number
  left: number
}

/**
 * An SVG sized to its container's width. It hands its children the inner
 * plot size; the margins hold axes and labels.
 */
export function Chart({
  label,
  height,
  margin,
  children,
}: {
  label: string
  height: number
  margin: Margin
  children: (inner: Size) => ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.round(entry!.contentRect.width)),
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const inner = {
    width: Math.max(width - margin.left - margin.right, 0),
    height: height - margin.top - margin.bottom,
  }
  return (
    <div ref={ref} className="cx-chart">
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="group"
          aria-label={label}
          className="cx-svg"
        >
          <g transform={`translate(${margin.left},${margin.top})`}>
            {children(inner)}
          </g>
        </svg>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Axis

/** A bottom axis: recessive ticks and gridlines, labels in secondary ink. */
export function AxisBottom({
  scale,
  height,
  format = String,
  label,
}: {
  scale: Scale
  height: number
  format?: (v: number) => string
  label?: string
}) {
  const [x0, x1] = [scale(scale.domain[0]), scale(scale.domain[1])]
  return (
    <g className="cx-axis" aria-hidden>
      {scale.ticks().map((t) => (
        <g key={t} transform={`translate(${scale(t)},0)`}>
          <line className="cx-grid" y1={0} y2={height} />
          <text y={height + 16} textAnchor="middle">
            {format(t)}
          </text>
        </g>
      ))}
      <line className="cx-baseline" x1={x0} x2={x1} y1={height} y2={height} />
      {label && (
        <text
          className="cx-axis-label"
          x={(x0 + x1) / 2}
          y={height + 34}
          textAnchor="middle"
        >
          {label}
        </text>
      )}
    </g>
  )
}

/** A reference line across the plot, e.g. "no effect" at 1. */
export function RefLine({
  x,
  height,
  label,
}: {
  x: number
  height: number
  label?: string
}) {
  return (
    <g className="cx-ref" aria-hidden>
      <line x1={x} x2={x} y1={-6} y2={height} />
      {label && (
        <text x={x} y={-10} textAnchor="middle">
          {label}
        </text>
      )}
    </g>
  )
}

// ---------------------------------------------------------------- Marks

export type Shape = 'circle' | 'square' | 'diamond' | 'triangle'

/** A point mark, at least 8px, in a shape so identity is never colour alone. */
export function PointMark({
  x,
  y,
  shape = 'circle',
  size = 9,
  color = 'var(--mc-series)',
}: {
  x: number
  y: number
  shape?: Shape
  size?: number
  color?: string
}) {
  const r = size / 2
  const common = { className: 'cx-point', style: { fill: color } }
  switch (shape) {
    case 'circle':
      return <circle cx={x} cy={y} r={r} {...common} />
    case 'square':
      return (
        <rect
          x={x - r}
          y={y - r}
          width={size}
          height={size}
          rx={1.5}
          {...common}
        />
      )
    case 'diamond':
      return (
        <path
          d={`M${x},${y - r * 1.3}L${x + r * 1.3},${y}L${x},${y + r * 1.3}L${x - r * 1.3},${y}Z`}
          {...common}
        />
      )
    case 'triangle':
      return (
        <path
          d={`M${x},${y - r * 1.2}L${x + r * 1.2},${y + r}L${x - r * 1.2},${y + r}Z`}
          {...common}
        />
      )
  }
}

/** An interval: a 2px line with short end caps. */
export function IntervalMark({
  x0,
  x1,
  y,
  color = 'var(--mc-series)',
}: {
  x0: number
  x1: number
  y: number
  color?: string
}) {
  return (
    <g className="cx-interval" style={{ stroke: color }}>
      <line x1={x0} x2={x1} y1={y} y2={y} />
      <line x1={x0} x2={x0} y1={y - 4} y2={y + 4} />
      <line x1={x1} x2={x1} y1={y - 4} y2={y + 4} />
    </g>
  )
}

// ---------------------------------------------------------------- Legend

/** The key, in HTML: a shape and colour beside words in ink. */
export function Legend({
  items,
}: {
  items: { label: string; shape: Shape; color: string }[]
}) {
  return (
    <ul className="cx-legend" aria-label="Legend">
      {items.map((i) => (
        <li key={i.label}>
          <svg width={14} height={14} aria-hidden>
            <PointMark x={7} y={7} shape={i.shape} size={9} color={i.color} />
          </svg>
          {i.label}
        </li>
      ))}
    </ul>
  )
}

// ---------------------------------------------------------------- Focus

/**
 * Keyboard focus over a chart's marks: one tab stop for the chart, arrows
 * move between marks, Home and End jump. Each mark is named in words.
 */
export function useMarkFocus(count: number, axis: 'rows' | 'across') {
  const [active, setActive] = useState(0)
  const [focused, setFocused] = useState(false)
  const refs = useRef<(SVGGElement | null)[]>([])
  const [prev, next] =
    axis === 'rows' ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight']
  const onKeyDown = (e: KeyboardEvent) => {
    const to =
      e.key === next
        ? Math.min(active + 1, count - 1)
        : e.key === prev
          ? Math.max(active - 1, 0)
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? count - 1
              : -1
    if (to < 0) return
    e.preventDefault()
    setActive(to)
    refs.current[to]?.focus()
  }
  const markProps = (i: number, label: string) => ({
    ref: (el: SVGGElement | null) => {
      refs.current[i] = el
    },
    tabIndex: i === active ? 0 : -1,
    role: 'img' as const,
    'aria-label': label,
    'data-active': (focused && i === active) || undefined,
    onKeyDown,
    onFocus: () => {
      setActive(i)
      setFocused(true)
    },
    onBlur: () => setFocused(false),
    onPointerEnter: () => setActive(i),
  })
  return { active, focused, markProps }
}
