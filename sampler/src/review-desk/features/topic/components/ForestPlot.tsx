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
import { useHref } from '../../../href'
import type { Effect } from '../data/effects'

const interval = ({ low, high }: Effect) => `${low} to ${high}`

/** Each paper's odds ratio on a log scale, in an interval of its 95% CI, with
 *  a line at 1, no effect. */
export default function ForestPlot({
  effects,
  topic,
}: {
  effects: Effect[]
  topic: string
}) {
  const href = useHref()
  const reach = [1, ...effects.flatMap((e) => [e.low, e.high])]
  const domain: [number, number] = [
    Math.min(...reach) / 1.25,
    Math.max(...reach) * 1.25,
  ]
  return (
    <ChartFrame
      label="Odds ratio of each paper, with its 95% interval"
      height={effects.length * 36 + 80}
      margin={{ left: 140, bottom: 56 }}
      marks={effects.map(
        (e) => `${e.paper.cite}: odds ratio ${e.ratio}, 95% CI ${interval(e)}`,
      )}
      table={
        <table>
          <thead>
            <tr>
              <th scope="col">Paper</th>
              <th scope="col">Odds ratio</th>
              <th scope="col">95% CI</th>
            </tr>
          </thead>
          <tbody>
            {effects.map((e) => (
              <tr key={e.paper.id}>
                <th scope="row">
                  <a
                    href={href({
                      to: '/topics/$topic/papers/$paper',
                      params: { topic, paper: e.paper.id },
                    })}
                  >
                    {e.paper.cite}
                  </a>
                </th>
                <td>{e.ratio}</td>
                <td>{interval(e)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {({ width, height }) => {
        const x = scaleLog(domain, [0, width])
        const y = scaleBand(
          effects.map((e) => e.paper.id),
          [0, height],
        )
        const cite = new Map(effects.map((e) => [e.paper.id, e.paper.cite]))
        return (
          <>
            <Axis scale={x} side="bottom" label="Odds ratio (log scale)" />
            <Axis
              scale={y}
              side="left"
              format={(id: string) => cite.get(id)!}
            />
            <ReferenceLine x={x(1)} label="No effect" />
            {effects.map((e, index) => {
              const top = y(e.paper.id)
              const at = top + y.bandwidth / 2
              return (
                <ChartMark
                  key={e.paper.id}
                  index={index}
                  hit={{ x: 0, y: top, width, height: y.bandwidth }}
                >
                  <IntervalMark x0={x(e.low)} x1={x(e.high)} y={at} />
                  <PointMark x={x(e.ratio)} y={at} shape="square" />
                </ChartMark>
              )
            })}
          </>
        )
      }}
    </ChartFrame>
  )
}
