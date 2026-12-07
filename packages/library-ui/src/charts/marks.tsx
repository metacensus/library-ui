/** A series slot, coloured by its `--mc-series-*` role; `'ink'` marks a summary or emphasis. */
export type Series = 1 | 2 | 3 | 'ink'
export type Shape = 'circle' | 'square' | 'diamond' | 'triangle'

const series = (slot: Series) => `mc-chart-series-${slot}`

/** A point at (`x`, `y`) px in a shape, `size` px across and never under 8. */
export function PointMark({
  x,
  y,
  shape = 'circle',
  size = 10,
  series: slot = 1,
}: {
  x: number
  y: number
  shape?: Shape
  size?: number
  series?: Series
}) {
  const r = Math.max(8, size) / 2
  const className = `mc-chart-point ${series(slot)}`
  switch (shape) {
    case 'circle':
      return <circle className={className} cx={x} cy={y} r={r} />
    case 'square':
      return (
        <rect
          className={className}
          x={x - r}
          y={y - r}
          width={2 * r}
          height={2 * r}
        />
      )
    case 'diamond':
      // Wider than the square by its diagonal, so the two read as one size.
      return (
        <path
          className={className}
          d={`M${x} ${y - 1.3 * r}L${x + 1.3 * r} ${y}L${x} ${y + 1.3 * r}L${x - 1.3 * r} ${y}Z`}
        />
      )
    case 'triangle':
      return (
        <path
          className={className}
          d={`M${x} ${y - 1.2 * r}L${x + 1.2 * r} ${y + r}L${x - 1.2 * r} ${y + r}Z`}
        />
      )
  }
}

const CAP = 4

/**
 * An interval from `x0` to `x1` at `y`, or from `y0` to `y1` at `x`, in px, with a
 * cap at each end, or an arrowhead at an `open` end the interval runs past.
 */
export function IntervalMark({
  series: slot = 1,
  open,
  ...at
}: (
  { x0: number; x1: number; y: number } | { y0: number; y1: number; x: number }
) & { series?: Series; open?: 'start' | 'end' | 'both' }) {
  const [a, b, across] =
    'x0' in at ? [at.x0, at.x1, at.y] : [at.y0, at.y1, at.x]
  /** The point `along` the interval and `off` it, in px. */
  const point = (along: number, off = 0) =>
    'x0' in at ? `${along} ${across + off}` : `${across + off} ${along}`
  /** The end at `along`: a cap across the line, or open, an arrowhead pointing `away` (±1). */
  const end = (along: number, away: number, isOpen: boolean) =>
    isOpen
      ? `M${point(along - away * CAP, -CAP)}L${point(along)}L${point(along - away * CAP, CAP)}`
      : `M${point(along, -CAP)}L${point(along, CAP)}`
  const away = Math.sign(b - a) || 1
  return (
    <path
      className={`mc-chart-interval ${series(slot)}`}
      d={`M${point(a)}L${point(b)}${end(a, -away, open === 'start' || open === 'both')}${end(b, away, open === 'end' || open === 'both')}`}
    />
  )
}

/**
 * A dashed line across the plot at `x` or `y` px, such as "no effect" at 1,
 * with its `label` above or at its end. It spans its SVG viewport.
 */
export function ReferenceLine({
  label,
  ...at
}: ({ x: number } | { y: number }) & { label?: string }) {
  return (
    <g className="mc-chart-reference" aria-hidden="true">
      {'x' in at ? (
        <>
          <line x1={at.x} x2={at.x} y1="0" y2="100%" />
          {label && (
            <text x={at.x} y="-6" textAnchor="middle">
              {label}
            </text>
          )}
        </>
      ) : (
        <>
          <line x1="0" x2="100%" y1={at.y} y2={at.y} />
          {label && (
            <text x="100%" y={at.y - 6} textAnchor="end">
              {label}
            </text>
          )}
        </>
      )}
    </g>
  )
}
