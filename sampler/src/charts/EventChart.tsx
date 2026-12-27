import {
  Axis,
  ChartFrame,
  ChartMark,
  Legend,
  PointMark,
  scaleTime,
} from '@metacensus/library-ui'

const KINDS = {
  extracted: { label: 'Extracted', series: 1, shape: 'circle' },
  reviewed: { label: 'Reviewed', series: 2, shape: 'square' },
  qc: { label: 'QC', series: 3, shape: 'diamond' },
} as const

// Fictional reviews: no real paper.
const EVENTS = [
  { date: '2026-01-12', kind: 'extracted', what: '13 values, by extractor v3' },
  {
    date: '2026-01-20',
    kind: 'reviewed',
    what: 'A. Example, 2 values changed',
  },
  { date: '2026-02-03', kind: 'qc', what: 'B. Sample sent it back' },
  { date: '2026-02-10', kind: 'reviewed', what: 'A. Example, revised' },
  { date: '2026-03-02', kind: 'extracted', what: 'Re-run on the new PDF' },
  { date: '2026-03-09', kind: 'qc', what: 'B. Sample passed it' },
] as const

const day = (iso: string) => new Date(`${iso}T00:00:00Z`)
const short = (date: Date) =>
  date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })

/** An event chart: a paper's review history over time, each kind of event a
 *  series and a shape. */
export function EventChart() {
  return (
    <ChartFrame
      label="This paper's review history"
      height={112}
      margin={{ top: 16, bottom: 40 }}
      legend={<Legend items={Object.values(KINDS)} />}
      marks={EVENTS.map(
        (event) =>
          `${short(day(event.date))}, ${KINDS[event.kind].label}: ${event.what}`,
      )}
      table={
        <table className="mc-table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Event</th>
              <th scope="col">What</th>
            </tr>
          </thead>
          <tbody>
            {EVENTS.map((event) => (
              <tr key={event.date}>
                <th scope="row">{short(day(event.date))}</th>
                <td>{KINDS[event.kind].label}</td>
                <td>{event.what}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {({ width, height }) => {
        const x = scaleTime([day('2026-01-05'), day('2026-03-16')], [0, width])
        return (
          <>
            <Axis scale={x} side="bottom" format={short} />
            {EVENTS.map((event, index) => {
              const at = x(day(event.date))
              const { series, shape } = KINDS[event.kind]
              return (
                <ChartMark
                  key={event.date}
                  index={index}
                  hit={{ x: at - 12, y: 0, width: 24, height }}
                >
                  <PointMark
                    x={at}
                    y={height / 2}
                    shape={shape}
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
