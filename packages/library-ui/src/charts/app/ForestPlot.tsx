import { useId } from 'react'
import { Axis } from '../Axis.js'
import { IntervalMark, PointMark, ReferenceLine } from '../marks.js'
import { scaleLinear, scaleLog, type Scale } from '../scales.js'
import { ChartFrame, ChartMark } from './ChartFrame.js'

/** A study, or the pooled estimate: an estimate, its 95% interval and, for a study, its weight. */
export type ForestRow = {
  key: string
  label: string
  estimate: number
  low: number
  high: number
  /** A share, 0 to 1; sizes the square by area and prints as a percentage. */
  weight?: number
}

export type ForestPlotProps = {
  label: string
  /** "RR": heads the estimate column and the table. */
  measure: string
  studies: readonly ForestRow[]
  pooled?: ForestRow & { prediction?: readonly [number, number] }
  /** Log by default. */
  scale?: 'log' | 'linear'
  /** The reference line: 1 on a log scale, 0 on a linear one by default. */
  nullValue?: number
  /** Shared with a second plot; `forestDomain` makes one. */
  domain?: readonly [number, number]
  /** Row keys, top to bottom; a key with no study is an empty row reading "left out". A study missing from it follows the rest. */
  order?: readonly string[]
  /** The height of a row in px, 28 by default. */
  rowHeight?: number
  initialWidth?: number
}

type Interval = { low: number; high: number }

/** The room outside the plot for the label column, the estimate and weight columns, their headings and the axis, in px. */
const LEFT = 136
const RIGHT = 168
const TOP = 28
const BOTTOM = 56

/** The values `mantissas` times each power of ten around `lo` to `hi`, ascending. */
function decades(lo: number, hi: number, mantissas: readonly number[]) {
  const first = Math.floor(Math.log10(lo)) - 1
  const last = Math.ceil(Math.log10(hi)) + 1
  return Array.from({ length: last - first + 1 }, (_, i) => first + i)
    .flatMap((e) => mantissas.map((m) => Number(`${m}e${e}`)))
    .sort((a, b) => a - b)
}

/** `[lo, hi]` widened to the log scale's ticks: 1, 2 and 5 per decade, or powers of ten past three decades. */
function widenLog(lo: number, hi: number): [number, number] {
  const widen = (mantissas: readonly number[]): [number, number] => {
    const grid = decades(lo, hi, mantissas)
    const a = grid.filter((g) => g <= lo * (1 + 1e-9)).length - 1
    const b = grid.findIndex((g) => g >= hi * (1 - 1e-9))
    // A zero-width domain takes the tick either side.
    return a < b ? [grid[a]!, grid[b]!] : [grid[a - 1]!, grid[b + 1]!]
  }
  const [a, b] = widen([1, 2, 5])
  return b / a > 1000 + 1e-6 ? widen([1]) : [a, b]
}

/**
 * One domain covering the null value and every interval of every set given,
 * widened to the scale's ticks, so two plots share it: `scale` is `'log'` by
 * default and `nullValue` 1 on a log scale and 0 on a linear one. On a log
 * scale a bound at or below 0 is left out, as the plot draws it as an open
 * arrow; with no bound left, 0.1 to 10.
 */
export function forestDomain(
  {
    scale = 'log',
    nullValue = scale === 'log' ? 1 : 0,
  }: { scale?: 'log' | 'linear'; nullValue?: number },
  ...sets: readonly (readonly Interval[])[]
): readonly [number, number] {
  const bounds = [
    nullValue,
    ...sets.flat().flatMap(({ low, high }) => [low, high]),
  ].filter(
    (bound) => Number.isFinite(bound) && (scale === 'linear' || bound > 0),
  )
  if (bounds.length === 0) return [0.1, 10]
  const [lo, hi] = [Math.min(...bounds), Math.max(...bounds)]
  if (scale === 'log') return widenLog(lo, hi)
  return lo === hi
    ? [lo - 1, hi + 1]
    : scaleLinear([lo, hi], [0, 1], { nice: true }).domain
}

const fixed = (value: number) => value.toFixed(2)
const percent = (share: number) => `${(share * 100).toFixed(1)}%`
const interval = (low: number, high: number) =>
  `${fixed(low)} to ${fixed(high)}`

/** One row of the plot: a study, an empty row for a key with none, or the pooled estimate. */
type Line = { key: string; label: string; row?: ForestRow; pooled?: true }

/** A mark's words: its label, then its estimate, interval, weight and prediction interval. */
function said(
  { label, row, pooled }: Line,
  measure: string,
  prediction?: readonly [number, number],
) {
  if (!row) return `${label}: left out`
  return [
    `${label}: ${measure} ${fixed(row.estimate)}, 95% CI ${interval(row.low, row.high)}`,
    row.weight === undefined ? '' : `weight ${percent(row.weight)}`,
    pooled && prediction
      ? `prediction interval ${interval(...prediction)}`
      : '',
  ]
    .filter(Boolean)
    .join(', ')
}

/**
 * A forest plot in a `ChartFrame`: a row per study with its estimate, 95%
 * interval and weight, the pooled estimate a diamond spanning its interval, and
 * a reference line at the null. Two plots given one `domain` and `order` share
 * one scale and row order.
 */
export function ForestPlot({
  label,
  measure,
  studies,
  pooled,
  scale = 'log',
  nullValue = scale === 'log' ? 1 : 0,
  domain,
  order,
  rowHeight = 28,
  initialWidth,
}: ForestPlotProps) {
  const clip = `forest-${useId().replace(/:/g, '')}`
  const prediction = pooled?.prediction
  const [lo, hi] =
    domain ??
    forestDomain(
      { scale, nullValue },
      studies,
      pooled ? [pooled] : [],
      prediction ? [{ low: prediction[0], high: prediction[1] }] : [],
    )
  const byKey = new Map(studies.map((study) => [study.key, study]))
  const keys = order
    ? [...order, ...studies.map((s) => s.key).filter((k) => !order.includes(k))]
    : studies.map((study) => study.key)
  const lines: Line[] = keys.map((key) => {
    const row = byKey.get(key)
    return { key, label: row?.label ?? key, row }
  })
  if (pooled)
    lines.push({
      key: pooled.key,
      label: pooled.label,
      row: pooled,
      pooled: true,
    })

  const gap = rowHeight / 2
  const pooledHeight = prediction ? rowHeight * 1.6 : rowHeight
  const plotHeight = keys.length * rowHeight + (pooled ? gap + pooledHeight : 0)
  const heaviest = Math.max(0, ...studies.map((s) => s.weight ?? 0))
  /** A square's side: its area follows the weight, the heaviest study's the largest, and never under 8px, so a study under about a fifth of the heaviest's weight draws at that size. */
  const side = (weight?: number) =>
    weight === undefined || heaviest === 0
      ? 10
      : Math.max(8, Math.min(18, rowHeight - 8) * Math.sqrt(weight / heaviest))
  const showWeight = lines.some((line) => line.row?.weight !== undefined)

  return (
    <ChartFrame
      label={label}
      height={TOP + plotHeight + BOTTOM}
      margin={{ top: TOP, right: RIGHT, bottom: BOTTOM, left: LEFT }}
      initialWidth={initialWidth}
      marks={lines.map((line) => said(line, measure, prediction))}
      table={
        <table>
          <thead>
            <tr>
              <th scope="col">Study</th>
              <th scope="col">{measure}</th>
              <th scope="col">95% CI</th>
              {showWeight && <th scope="col">Weight</th>}
            </tr>
          </thead>
          <tbody>
            {lines.map(({ key, label, row }) => (
              <tr key={key}>
                <th scope="row">{label}</th>
                {row ? (
                  <>
                    <td>{fixed(row.estimate)}</td>
                    <td>{interval(row.low, row.high)}</td>
                    {showWeight && (
                      <td>
                        {row.weight === undefined ? '' : percent(row.weight)}
                      </td>
                    )}
                  </>
                ) : (
                  <td colSpan={showWeight ? 3 : 2}>left out</td>
                )}
              </tr>
            ))}
            {pooled && prediction && (
              <tr>
                <th scope="row">{pooled.label}, prediction interval</th>
                <td></td>
                <td>{interval(...prediction)}</td>
                {showWeight && <td></td>}
              </tr>
            )}
          </tbody>
        </table>
      }
    >
      {({ width }) => {
        const x: Scale<number> =
          scale === 'log'
            ? scaleLog([lo, hi], [0, width])
            : scaleLinear([lo, hi], [0, width])
        const px = (value: number) =>
          scale === 'log' && !(value > 0)
            ? 0
            : Math.min(width, Math.max(0, x(value)))
        const nullShown = nullValue >= lo && nullValue <= hi
        const ticks = x.ticks(Math.max(2, Math.round(width / 80)))
        /** An interval's ends in px, open where it runs past the domain. */
        const span = (a: number, b: number) => ({
          x0: px(a),
          x1: px(b),
          open:
            a < lo
              ? b > hi
                ? ('both' as const)
                : ('start' as const)
              : b > hi
                ? ('end' as const)
                : undefined,
        })
        return (
          <>
            <Axis
              scale={x}
              side="bottom"
              label={scale === 'log' ? `${measure} (log scale)` : measure}
              ticks={
                ticks.length >= 3
                  ? ticks
                  : [
                      lo,
                      ...(nullShown && nullValue > lo && nullValue < hi
                        ? [nullValue]
                        : []),
                      hi,
                    ]
              }
            />
            <clipPath id={clip}>
              <rect
                x={-LEFT}
                y={-TOP}
                width={LEFT - 12}
                height={TOP + plotHeight + BOTTOM}
              />
            </clipPath>
            {nullShown && <ReferenceLine x={x(nullValue)} />}
            <g className="mc-chart-axis" aria-hidden="true">
              <text x={-LEFT} y={-10}>
                Study
              </text>
              <text x={width + 8} y={-10}>
                {measure} (95% CI)
              </text>
              {showWeight && (
                <text x={width + RIGHT - 4} y={-10} textAnchor="end">
                  Weight
                </text>
              )}
            </g>
            {lines.map((line, index) => {
              const { row } = line
              const y = index * rowHeight + (line.pooled ? gap : 0)
              const mid = y + rowHeight / 2
              return (
                <ChartMark
                  key={line.key}
                  index={index}
                  hit={{
                    x: -LEFT,
                    y,
                    width: width + LEFT + RIGHT,
                    height: line.pooled ? pooledHeight : rowHeight,
                  }}
                >
                  <text
                    className="mc-forest-cell"
                    clipPath={`url(#${clip})`}
                    y={y + rowHeight / 2}
                    x={-LEFT}
                    dy="0.32em"
                    aria-hidden="true"
                  >
                    {line.label}
                  </text>
                  {row ? (
                    <>
                      <g className="mc-forest-cell" aria-hidden="true">
                        <text x={width + 8} y={mid} dy="0.32em">
                          {fixed(row.estimate)} ({fixed(row.low)}–
                          {fixed(row.high)})
                        </text>
                        {row.weight !== undefined && (
                          <text
                            x={width + RIGHT - 4}
                            y={mid}
                            dy="0.32em"
                            textAnchor="end"
                          >
                            {percent(row.weight)}
                          </text>
                        )}
                      </g>
                      {line.pooled ? (
                        <>
                          <path
                            className="mc-chart-point mc-chart-series-ink"
                            d={`M${px(row.low)} ${mid}L${px(row.estimate)} ${mid - rowHeight * 0.3}L${px(row.high)} ${mid}L${px(row.estimate)} ${mid + rowHeight * 0.3}Z`}
                          />
                          {prediction && (
                            <IntervalMark
                              {...span(...prediction)}
                              y={mid + rowHeight * 0.55}
                              series="ink"
                            />
                          )}
                        </>
                      ) : (
                        <>
                          <IntervalMark {...span(row.low, row.high)} y={mid} />
                          <PointMark
                            x={px(row.estimate)}
                            y={mid}
                            shape="square"
                            size={side(row.weight)}
                          />
                        </>
                      )}
                    </>
                  ) : (
                    <text
                      className="mc-forest-cell"
                      x={width + 8}
                      y={mid}
                      dy="0.32em"
                      aria-hidden="true"
                    >
                      left out
                    </text>
                  )}
                </ChartMark>
              )
            })}
          </>
        )
      }}
    </ChartFrame>
  )
}
