import {
  Axis,
  ChartFrame,
  ChartMark,
  PointMark,
  scaleBand,
  scaleLinear,
} from '@metacensus/library-ui'
import type { Survey } from './sample'

/** The responses the listed surveys hold, summed by country. */
export function ResponsesByCountry({ surveys }: { surveys: Survey[] }) {
  const totals = [
    ...surveys
      .reduce(
        (sums, s) =>
          sums.set(s.country, (sums.get(s.country) ?? 0) + s.responses),
        new Map<string, number>(),
      )
      .entries(),
  ].map(([country, responses]) => ({ country, responses }))
  const say = (n: number) => n.toLocaleString('en')
  return (
    <ChartFrame
      label="Responses by country"
      height={totals.length * 32 + 72}
      margin={{ left: 80 }}
      marks={totals.map((t) => `${t.country}: ${say(t.responses)} responses`)}
      table={
        <table>
          <thead>
            <tr>
              <th scope="col">Country</th>
              <th scope="col">Responses</th>
            </tr>
          </thead>
          <tbody>
            {totals.map((t) => (
              <tr key={t.country}>
                <th scope="row">{t.country}</th>
                <td>{say(t.responses)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {({ width, height }) => {
        const x = scaleLinear(
          [0, Math.max(1, ...totals.map((t) => t.responses))],
          [0, width],
          { nice: true },
        )
        const y = scaleBand(
          totals.map((t) => t.country),
          [0, height],
        )
        return (
          <>
            <Axis scale={x} side="bottom" label="Responses" grid />
            <Axis scale={y} side="left" />
            {totals.map((t, index) => (
              <ChartMark
                key={t.country}
                index={index}
                hit={{ x: 0, y: y(t.country), width, height: y.bandwidth }}
              >
                <PointMark
                  x={x(t.responses)}
                  y={y(t.country) + y.bandwidth / 2}
                />
              </ChartMark>
            ))}
          </>
        )
      }}
    </ChartFrame>
  )
}
