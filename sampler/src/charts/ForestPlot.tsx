import {
  Axis,
  ChartFrame,
  ChartMark,
  IntervalMark,
  PointMark,
  ReferenceLine,
  scaleBand,
  scaleLog,
} from '@metacensus/library-ui'

// Fictional trials: no real results.
const ROWS = [
  { label: 'Colorectal', ratio: 3.1, low: 1.8, high: 5.2 },
  { label: 'Breast', ratio: 2.6, low: 1.1, high: 6.0 },
  { label: 'Gastric', ratio: 2.8, low: 1.0, high: 7.9 },
  { label: 'Other', ratio: 2.4, low: 0.7, high: 8.1 },
  { label: 'All tumours', ratio: 2.9, low: 1.9, high: 4.4, summary: true },
]

const interval = (row: (typeof ROWS)[number]) =>
  `${row.low.toFixed(1)} to ${row.high.toFixed(1)}`

/** A forest plot: odds ratios on a log scale, one row per tumour type, the
 *  pooled estimate a diamond in ink. */
export function ForestPlot() {
  return (
    <ChartFrame
      label="Odds ratio of severe toxicity in carriers, by tumour type"
      height={ROWS.length * 36 + 80}
      margin={{ left: 96, bottom: 56 }}
      marks={ROWS.map(
        (row) =>
          `${row.label}: odds ratio ${row.ratio.toFixed(1)}, 95% CI ${interval(row)}`,
      )}
      table={
        <table className="mc-table">
          <thead>
            <tr>
              <th scope="col">Tumour type</th>
              <th scope="col">Odds ratio</th>
              <th scope="col">95% CI</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                <td>{row.ratio.toFixed(1)}</td>
                <td>{interval(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {({ width, height }) => {
        const x = scaleLog([0.5, 10], [0, width])
        const y = scaleBand(
          ROWS.map((row) => row.label),
          [0, height],
        )
        return (
          <>
            <Axis scale={x} side="bottom" label="Odds ratio (log scale)" />
            <Axis scale={y} side="left" />
            <ReferenceLine x={x(1)} label="No effect" />
            {ROWS.map((row, index) => {
              const top = y(row.label)
              const series = row.summary ? 'ink' : 1
              return (
                <ChartMark
                  key={row.label}
                  index={index}
                  hit={{ x: 0, y: top, width, height: y.bandwidth }}
                >
                  <IntervalMark
                    x0={x(row.low)}
                    x1={x(row.high)}
                    y={top + y.bandwidth / 2}
                    series={series}
                  />
                  <PointMark
                    x={x(row.ratio)}
                    y={top + y.bandwidth / 2}
                    shape={row.summary ? 'diamond' : 'square'}
                    series={series}
                  />
                </ChartMark>
              )
            })}
          </>
        )
      }}
    </ChartFrame>
  )
}
