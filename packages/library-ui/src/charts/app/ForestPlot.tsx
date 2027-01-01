import { Fragment, useEffect, useId, type ReactNode } from 'react'
import { LOCALE } from '../../ground/locale.js'
import { Axis } from '../Axis.js'
import { IntervalMark, PointMark, ReferenceLine } from '../marks.js'
import { scaleLinear, scaleLog, type Scale } from '../scales.js'
import { ChartFrame, ChartMark } from './ChartFrame.js'

/** A study, or the pooled estimate: an estimate, its interval and, for a study, its weight. */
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
  scale?: 'log' | 'linear'
  /** The intervals' confidence level, in percent (95, not 0.95); unset, they read "interval". */
  level?: number
  /** The reference line. */
  nullValue?: number
  /** Shared with a second plot, from `forestDomain`: it holds the null and every interval. A point outside it is not drawn, and the null line is drawn only inside it. */
  domain?: readonly [number, number]
  /** Row keys, top to bottom; a key with no study is an empty row reading "left out". A study missing from it follows the rest. */
  order?: readonly string[]
  rowHeight?: number
  initialWidth?: number
  /** Writes every printed number, given the column it prints in: an estimate, an interval bound, a weight or a prediction-interval bound. Unset, they read to two decimals, a weight as a percentage in en-GB. */
  format?: (value: number, column: Column) => string
  /** Draws each printed value in place of its text, given a study's key, the column (`estimate` for the estimate, `interval` for its bounds, `weight`) and the formatted text. It may return any node, such as a link or a popover trigger; the plot draws it beside the row's mark, so it takes its own focus. Unset, the text prints as is. */
  renderValue?: (
    key: string,
    column: 'estimate' | 'interval' | 'weight',
    text: string,
  ) => ReactNode
}

/** The place a number prints in. */
type Column = 'estimate' | 'interval' | 'weight' | 'prediction'

type Interval = { low: number; high: number }

/** The room outside the plot for the label column, the estimate and weight columns, their headings and the axis, in px. */
const LEFT = 136
/** The label column's width: the margin less a gap. */
const LABEL = LEFT - 12
const RIGHT = 168
const TOP = 28
const BOTTOM = 56
/** The least the plot measures, in px: a narrower box scrolls its container. */
const MIN_PLOT = 200

/** The reference line's default: 1 on a log scale, 0 on a linear one. */
const nullOf = (scale: 'log' | 'linear') => (scale === 'log' ? 1 : 0)

/** On a log scale a bound at or below 0 is left out, as the plot draws it as an open arrow. */
export function forestDomain(
  {
    scale = 'log',
    nullValue = nullOf(scale),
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
  if (scale === 'log') return scaleLog([lo, hi], [0, 1], { nice: true }).domain
  return lo === hi
    ? [lo - 1, hi + 1]
    : scaleLinear([lo, hi], [0, 1], { nice: true }).domain
}

const number = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const share = new Intl.NumberFormat(LOCALE, {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
/** Rounded first, and `+ 0` makes -0 a 0, so a value that rounds to nothing is written with no sign. */
const fixed = (value: number) =>
  number.format(Math.round(value * 100) / 100 + 0)
const percent = (value: number) =>
  share.format(Math.round(value * 1000) / 1000 + 0)

const written = (value: number, column: Column) =>
  column === 'weight' ? percent(value) : fixed(value)
type Written = NonNullable<ForestPlotProps['format']>
const interval = (
  write: Written,
  low: number,
  high: number,
  column: Column = 'interval',
) => `${write(low, column)} to ${write(high, column)}`

/** One row of the plot: a study, an empty row for a key with none, or the pooled estimate. */
type Line = { key: string; label: string; row?: ForestRow; pooled?: true }

/** A mark's words: its label, then its estimate, interval, weight and prediction interval. */
function said(
  { label, row, pooled }: Line,
  write: Written,
  measure: string,
  named: string,
  prediction?: readonly [number, number],
) {
  if (!row) return `${label}: left out`
  return [
    `${label}: ${measure} ${write(row.estimate, 'estimate')}, ${named} ${interval(write, row.low, row.high)}`,
    row.weight === undefined ? '' : `weight ${write(row.weight, 'weight')}`,
    pooled && prediction
      ? `prediction interval ${interval(write, prediction[0], prediction[1], 'prediction')}`
      : '',
  ]
    .filter(Boolean)
    .join(', ')
}

/** A forest plot in a `ChartFrame`. Two plots given one `domain` and `order` share one scale and row order. */
export function ForestPlot({
  label,
  measure,
  studies,
  pooled,
  scale = 'log',
  level,
  nullValue = nullOf(scale),
  domain,
  order,
  rowHeight = 28,
  initialWidth,
  format,
  renderValue,
}: ForestPlotProps) {
  const write: Written = format ?? written
  const clip = `forest-${useId().replace(/:/g, '')}`
  const named = level === undefined ? 'interval' : `${level}% CI`
  const prediction = pooled?.prediction
  const [lo, hi] =
    domain ??
    forestDomain(
      { scale, nullValue },
      studies,
      pooled ? [pooled] : [],
      prediction ? [{ low: prediction[0], high: prediction[1] }] : [],
    )
  useEffect(() => {
    const keys = [...studies.map((s) => s.key), ...(pooled ? [pooled.key] : [])]
    if (
      process.env.NODE_ENV !== 'production' &&
      new Set(keys).size !== keys.length
    )
      console.warn(`ForestPlot "${label}" has a repeated study key.`)
  })
  const byKey = new Map(studies.map((study) => [study.key, study]))
  const keys = [
    ...new Set([...(order ?? []), ...studies.map((study) => study.key)]),
  ].filter((key) => key !== pooled?.key)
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
      minPlotWidth={MIN_PLOT}
      marks={lines.map((line) => said(line, write, measure, named, prediction))}
      table={
        <table>
          <thead>
            <tr>
              <th scope="col">Study</th>
              <th scope="col">{measure}</th>
              <th scope="col">{named[0]!.toUpperCase() + named.slice(1)}</th>
              {showWeight && <th scope="col">Weight</th>}
            </tr>
          </thead>
          <tbody>
            {lines.map(({ key, label, row }) => (
              <tr key={key}>
                <th scope="row">{label}</th>
                {row ? (
                  <>
                    <td>{write(row.estimate, 'estimate')}</td>
                    <td>{interval(write, row.low, row.high)}</td>
                    {showWeight && (
                      <td>
                        {row.weight === undefined
                          ? ''
                          : write(row.weight, 'weight')}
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
                <td>
                  {interval(write, prediction[0], prediction[1], 'prediction')}
                </td>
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
        const inside = (value: number) => value >= lo && value <= hi
        const px = (value: number) =>
          scale === 'log' && !(value > 0)
            ? 0
            : Math.min(width, Math.max(0, x(value)))
        const ticks = x.ticks(Math.max(2, Math.round(width / 80)))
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
                      ...(nullValue > lo && nullValue < hi ? [nullValue] : []),
                      hi,
                    ]
              }
            />
            <clipPath id={clip}>
              <rect
                x={-LEFT}
                y={-TOP}
                width={LABEL}
                height={TOP + plotHeight + BOTTOM}
              />
            </clipPath>
            {inside(nullValue) && <ReferenceLine x={x(nullValue)} />}
            <g className="mc-chart-axis" aria-hidden="true">
              <text x={-LEFT} y={-10}>
                Study
              </text>
              <text x={width + 8} y={-10}>
                {measure} ({named})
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
                <Fragment key={line.key}>
                  <ChartMark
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
                      y={mid}
                      x={-LEFT}
                      dy="0.32em"
                      aria-hidden="true"
                    >
                      {line.label}
                    </text>
                    {row ? (
                      <>
                        {!renderValue && (
                          <g className="mc-forest-cell" aria-hidden="true">
                            <text x={width + 8} y={mid} dy="0.32em">
                              {write(row.estimate, 'estimate')} (
                              {write(row.low, 'interval')}–
                              {write(row.high, 'interval')})
                            </text>
                            {row.weight !== undefined && (
                              <text
                                x={width + RIGHT - 4}
                                y={mid}
                                dy="0.32em"
                                textAnchor="end"
                              >
                                {write(row.weight, 'weight')}
                              </text>
                            )}
                          </g>
                        )}
                        {line.pooled ? (
                          <>
                            {inside(row.estimate) && (
                              <path
                                className="mc-chart-point mc-chart-series-ink"
                                d={`M${px(row.low)} ${mid}L${px(row.estimate)} ${mid - rowHeight * 0.3}L${px(row.high)} ${mid}L${px(row.estimate)} ${mid + rowHeight * 0.3}Z`}
                              />
                            )}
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
                            <IntervalMark
                              {...span(row.low, row.high)}
                              y={mid}
                            />
                            {inside(row.estimate) && (
                              <PointMark
                                x={px(row.estimate)}
                                y={mid}
                                shape="square"
                                size={side(row.weight)}
                              />
                            )}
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
                  {renderValue && row && (
                    <foreignObject
                      x={width + 8}
                      y={y}
                      width={RIGHT - 8}
                      height={rowHeight}
                    >
                      <div
                        style={{
                          display: 'flex',
                          height: '100%',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        <span className="mc-forest-cell">
                          {renderValue(
                            line.key,
                            'estimate',
                            write(row.estimate, 'estimate'),
                          )}{' '}
                          (
                          {renderValue(
                            line.key,
                            'interval',
                            `${write(row.low, 'interval')}–${write(row.high, 'interval')}`,
                          )}
                          )
                        </span>
                        {row.weight !== undefined && (
                          <span className="mc-forest-cell">
                            {renderValue(
                              line.key,
                              'weight',
                              write(row.weight, 'weight'),
                            )}
                          </span>
                        )}
                      </div>
                    </foreignObject>
                  )}
                </Fragment>
              )
            })}
          </>
        )
      }}
    </ChartFrame>
  )
}
