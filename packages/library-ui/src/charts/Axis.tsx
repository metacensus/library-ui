import type { BandScale, Scale } from './scales.js'

/** The least distance between two ticks' centres, in px, along each side. */
const APART = { bottom: 48, left: 20 }
/** How many ticks to ask a scale for: one per this many px, and ten at most. */
const EVERY = { bottom: 80, left: 40 }
/** A label's width at 12px, from its length: wider than most fonts draw it. */
const labelWidth = (label: string) => label.length * 7.5 + 8

/**
 * An axis along the plot's bottom or left: its line, each tick's label and, with
 * `grid`, a line across the plot. Ticks are `ticks`, or the scale's, thinned until
 * no two labels collide; a band scale's axis, on the left alone, labels every
 * key at its band's middle. Labels are `format`'s, or the scale's. The plot is
 * `plot`, or else the SVG viewport the axis sits in.
 */
export function Axis({
  scale,
  side,
  ticks,
  format,
  label,
  grid = false,
  plot,
}: (
  | { scale: Scale<number> | Scale<Date>; side: 'bottom' | 'left' }
  | { scale: BandScale; side: 'left' }
) & {
  ticks?: unknown[]
  format?: (value: never) => string
  label?: string
  grid?: boolean
  plot?: { width: number; height: number }
}) {
  const [r0, r1] = scale.range
  const band = 'bandwidth' in scale
  const at = band
    ? (key: unknown) => scale(key as string) + scale.bandwidth / 2
    : (scale as (value: unknown) => number)
  const write = (format ??
    (band ? String : (scale as Scale<unknown>).format)) as (
    value: unknown,
  ) => string
  const values =
    ticks ??
    (band
      ? scale.keys
      : (scale as Scale<unknown>).ticks(
          Math.min(
            10,
            Math.max(1, Math.round(Math.abs(r1 - r0) / EVERY[side])),
          ),
        ))
  const all = values
    .map((value) => ({ px: at(value), label: write(value) }))
    .sort((a, b) => a.px - b.px)
  const apart =
    side === 'bottom'
      ? Math.max(APART.bottom, ...all.map((t) => labelWidth(t.label)))
      : APART.left
  const shown = band
    ? all
    : all.reduce<typeof all>(
        (kept, tick) =>
          kept.length > 0 && tick.px - kept.at(-1)!.px < apart
            ? kept
            : [...kept, tick],
        [],
      )
  const [width, height] = plot ? [plot.width, plot.height] : ['100%', '100%']
  return side === 'bottom' ? (
    <g className="mc-chart-axis" aria-hidden="true">
      {grid &&
        shown.map(({ px }, i) => (
          <line
            key={i}
            className="mc-chart-grid"
            x1={px}
            x2={px}
            y1="0"
            y2={height}
          />
        ))}
      <line x1={r0} x2={r1} y1={height} y2={height} />
      {shown.map(({ px, label }, i) => (
        <text key={i} x={px} y={height} dy="20" textAnchor="middle">
          {label}
        </text>
      ))}
      {label && (
        <text x={(r0 + r1) / 2} y={height} dy="40" textAnchor="middle">
          {label}
        </text>
      )}
    </g>
  ) : (
    <g className="mc-chart-axis" aria-hidden="true">
      {grid &&
        shown.map(({ px }, i) => (
          <line
            key={i}
            className="mc-chart-grid"
            x1="0"
            x2={width}
            y1={px}
            y2={px}
          />
        ))}
      <line x1="0" x2="0" y1={r0} y2={r1} />
      {shown.map(({ px, label }, i) => (
        <text key={i} x="-8" y={px} dy="0.32em" textAnchor="end">
          {label}
        </text>
      ))}
      {label && (
        <text x="0" y={Math.min(r0, r1) - 12}>
          {label}
        </text>
      )}
    </g>
  )
}
