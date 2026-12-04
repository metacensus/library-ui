import { useSyncExternalStore } from 'react'
import {
  Axis,
  ChartFrame,
  ChartMark,
  IntervalMark,
  PointMark,
  ReferenceLine,
  scaleBand,
  scaleLinear,
} from '@metacensus/library-ui'
import { percent, regionRates, type RegionRate, type Survey } from './sample'

const ROW = 36
/** Room right of the plot for each row's value, drawn from the page's 48rem breakpoint up: the query is on the viewport, not on the chart's own width. */
const VALUE = 144

const WIDE = '(min-width: 48rem)'
const wide = (notify: () => void) => {
  const query = matchMedia(WIDE)
  query.addEventListener('change', notify)
  return () => query.removeEventListener('change', notify)
}

const interval = (r: RegionRate) => `${percent(r.low)}% to ${percent(r.high)}%`

/** A forest plot of a survey's response rate in each region, the national
 *  rate a diamond in ink and a dashed line through every row. */
export function RegionRates({ survey }: { survey: Survey }) {
  const showValues = useSyncExternalStore(
    wide,
    () => matchMedia(WIDE).matches,
    () => true,
  )
  const { regions, national } = regionRates(survey)
  const rows = [...regions, national]
  return (
    <ChartFrame
      label="Response rate by region, with 95% confidence interval"
      height={rows.length * ROW + 80}
      margin={{ left: 88, right: showValues ? VALUE : 24, bottom: 56 }}
      marks={rows.map(
        (r) =>
          `${r.region}: ${percent(r.rate)}%, 95% confidence interval ${interval(r)}`,
      )}
      table={
        <table>
          <thead>
            <tr>
              <th scope="col">Region</th>
              <th scope="col">Response rate</th>
              <th scope="col">95% confidence interval</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.region}>
                <th scope="row">{r.region}</th>
                <td>{percent(r.rate)}%</td>
                <td>{interval(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {({ width, height }) => {
        const x = scaleLinear(
          [
            Math.min(...rows.map((r) => r.low)),
            Math.max(...rows.map((r) => r.high)),
          ],
          [0, width],
          { nice: true },
        )
        const y = scaleBand(
          rows.map((r) => r.region),
          [0, height],
        )
        return (
          <>
            <Axis
              scale={x}
              side="bottom"
              label="Response rate (%)"
              format={(value: number) => `${value}%`}
            />
            <Axis scale={y} side="left" />
            <ReferenceLine x={x(national.rate)} label="National rate" />
            {rows.map((r, index) => {
              const top = y(r.region)
              const middle = top + y.bandwidth / 2
              const series = r === national ? 'ink' : 1
              return (
                <ChartMark
                  key={r.region}
                  index={index}
                  hit={{ x: 0, y: top, width, height: y.bandwidth }}
                >
                  <IntervalMark
                    x0={x(r.low)}
                    x1={x(r.high)}
                    y={middle}
                    series={series}
                  />
                  <PointMark
                    x={x(r.rate)}
                    y={middle}
                    shape={r === national ? 'diamond' : 'circle'}
                    series={series}
                  />
                  {showValues && (
                    <text
                      className="app-rate-value"
                      x={width + 12}
                      y={middle}
                      dominantBaseline="middle"
                    >
                      {percent(r.rate)}% ({percent(r.low)} to {percent(r.high)})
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
