// Sketch 8: should charts come from library-ui? The same data drawn with
// candidate primitives, so the options can be judged on something real.
import { Checkbox, SegmentedControl } from '@metacensus/library-ui'
import { useState } from 'react'
import { Named, XrayContext } from '../choice/parts'
import {
  AxisBottom,
  Chart,
  IntervalMark,
  Legend,
  PointMark,
  RefLine,
  scaleLinear,
  scaleLog,
  useMarkFocus,
  type Scale,
  type Shape,
} from './parts'

// ---------------------------------------------------------------- Data

type Row = {
  label: string
  or: number
  lo: number
  hi: number
  overall?: boolean
}

const ROWS: Row[] = [
  { label: 'Colorectal', or: 3.1, lo: 1.8, hi: 5.2 },
  { label: 'Breast', or: 2.6, lo: 1.1, hi: 6.0 },
  { label: 'Gastric', or: 2.8, lo: 1.0, hi: 7.9 },
  { label: 'Other', or: 2.4, lo: 0.7, hi: 8.1 },
  { label: 'All tumours', or: 2.9, lo: 1.9, hi: 4.4, overall: true },
]

type Kind = 'extracted' | 'reviewed' | 'qc'

/** Categorical slots in fixed order, each with a shape. Run through the validator. */
const KINDS: Record<Kind, { label: string; shape: Shape; color: string }> = {
  extracted: {
    label: 'Extracted',
    shape: 'circle',
    color: 'var(--mc-blue-mid)',
  },
  reviewed: {
    label: 'Reviewed',
    shape: 'square',
    color: 'var(--mc-purple-mid)',
  },
  qc: { label: 'QC', shape: 'diamond', color: 'var(--mc-gold-bold)' },
}

const EVENTS: { date: string; kind: Kind; what: string }[] = [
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
]

const ratio = (r: Row) =>
  `${r.or.toFixed(1)} (95% CI ${r.lo.toFixed(1)} to ${r.hi.toFixed(1)})`
const day = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })

// ---------------------------------------------------------------- Page

export default function ChartsSketch() {
  const [xray, setXray] = useState(true)
  const [scale, setScale] = useState<'log' | 'linear'>('log')
  const [table, setTable] = useState(false)
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  return (
    <XrayContext.Provider value={xray}>
      <Rules />
      <div className="cx-split">
        <section
          className="cx-app"
          aria-label="The pretend app"
          style={{ colorScheme: theme }}
        >
          <h2>Severe toxicity in DPYD carriers, by tumour type</h2>
          <p className="cx-sub">
            Odds ratio with 95% confidence interval. Fictional sample data.
          </p>
          {table ? (
            <ForestTable />
          ) : (
            <Named
              name="Chart, scaleLog, AxisBottom, RefLine, IntervalMark, PointMark, useMarkFocus"
              why="option A: the project composes this forest plot from primitives"
              keys="Tab into the chart, ↑ ↓ between rows, Home, End"
            >
              <ForestPlot log={scale === 'log'} />
            </Named>
          )}
          <h2>This paper’s review history</h2>
          {table ? (
            <TimelineTable />
          ) : (
            <Named
              name="Chart, a time scale, PointMark, Legend, useMarkFocus"
              why="the same primitives, a different chart: three kinds of event, each a shape"
              keys="Tab into the chart, ← → between events"
            >
              <Timeline />
            </Named>
          )}
        </section>
        <aside className="cx-sim" aria-label="Simulate">
          <h2>Simulate</h2>
          <Checkbox
            label="X-ray: name the primitives each chart uses"
            checked={xray}
            onChange={(e) => setXray(e.target.checked)}
          />
          <SegmentedControl
            label="Odds-ratio scale"
            value={scale}
            onChange={setScale}
            options={[
              { value: 'log', label: 'Log' },
              { value: 'linear', label: 'Linear' },
            ]}
          />
          <Checkbox
            label="Show the data as tables"
            checked={table}
            onChange={(e) => setTable(e.target.checked)}
          />
          <SegmentedControl
            label="Preview the app in"
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
          <ColourCheck />
          <details>
            <summary>What to judge</summary>
            <ul>
              <li>
                Switch to Linear: the intervals look lopsided and “Other”
                swallows the plot. Should the library pick log for ratios, or
                leave it to each project?
              </li>
              <li>
                Tab into the forest plot and use the arrows. Is a readout under
                the chart enough, or do you want a tooltip by the mark?
              </li>
              <li>
                The timeline and the forest plot share every primitive. Is that
                reuse worth the library owning them (option A)?
              </li>
              <li>
                Preview in dark. Do the gold QC diamonds still read? The
                validator says gold is a little too light there.
              </li>
              <li>
                Would you rather import a finished <code>ForestPlot</code>{' '}
                (option B) and accept that the next chart is a new request?
              </li>
            </ul>
          </details>
        </aside>
      </div>
    </XrayContext.Provider>
  )
}

// ---------------------------------------------------------------- Forest plot

function ForestPlot({ log }: { log: boolean }) {
  const { active, markProps } = useMarkFocus(ROWS.length, 'rows')
  const rowH = 34
  const margin = { top: 22, right: 140, bottom: 44, left: 104 }
  const height = margin.top + margin.bottom + ROWS.length * rowH
  const current = ROWS[active]!
  return (
    <>
      <Chart
        label="Forest plot: odds ratio of severe toxicity in carriers, by tumour type"
        height={height}
        margin={margin}
      >
        {({ width, height: h }) => {
          const x: Scale = log
            ? scaleLog([0.5, 10], [0, width])
            : scaleLinear([0, 9], [0, width])
          return (
            <>
              <AxisBottom
                scale={x}
                height={h}
                format={(v) => (v < 1 ? String(v) : v.toFixed(0))}
                label={`Odds ratio (${log ? 'log' : 'linear'} scale)`}
              />
              <RefLine x={x(1)} height={h} label="No effect" />
              {ROWS.map((r, i) => {
                const y = i * rowH + rowH / 2
                const color = r.overall
                  ? 'var(--mc-ink-accent)'
                  : 'var(--mc-series)'
                return (
                  <g
                    key={r.label}
                    className="cx-row"
                    {...markProps(i, `${r.label}: odds ratio ${ratio(r)}`)}
                  >
                    <rect
                      className="cx-hit"
                      x={-margin.left}
                      y={y - rowH / 2}
                      width={width + margin.left + margin.right}
                      height={rowH}
                    />
                    {r.overall && (
                      <line
                        className="cx-divider"
                        x1={-margin.left}
                        x2={width + margin.right}
                        y1={y - rowH / 2}
                        y2={y - rowH / 2}
                      />
                    )}
                    <text
                      className={r.overall ? 'cx-label cx-strong' : 'cx-label'}
                      x={-margin.left + 4}
                      y={y + 4}
                    >
                      {r.label}
                    </text>
                    <IntervalMark
                      x0={x(r.lo)}
                      x1={x(r.hi)}
                      y={y}
                      color={color}
                    />
                    <PointMark
                      x={x(r.or)}
                      y={y}
                      shape={r.overall ? 'diamond' : 'square'}
                      size={r.overall ? 12 : 9}
                      color={color}
                    />
                    <text
                      className="cx-value"
                      x={width + margin.right - 4}
                      y={y + 4}
                      textAnchor="end"
                    >
                      {r.or.toFixed(1)} ({r.lo.toFixed(1)}–{r.hi.toFixed(1)})
                    </text>
                  </g>
                )
              })}
            </>
          )
        }}
      </Chart>
      <p className="cx-readout" aria-hidden>
        <strong>{current.label}</strong>: odds ratio {ratio(current)}
      </p>
    </>
  )
}

function ForestTable() {
  return (
    <table className="cx-table">
      <caption>Odds ratio of severe toxicity in carriers</caption>
      <thead>
        <tr>
          <th scope="col">Tumour type</th>
          <th scope="col">Odds ratio</th>
          <th scope="col">95% CI</th>
        </tr>
      </thead>
      <tbody>
        {ROWS.map((r) => (
          <tr key={r.label}>
            <th scope="row">{r.label}</th>
            <td>{r.or.toFixed(1)}</td>
            <td>
              {r.lo.toFixed(1)} to {r.hi.toFixed(1)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// ---------------------------------------------------------------- Timeline

const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`)

function Timeline() {
  const { active, markProps } = useMarkFocus(EVENTS.length, 'across')
  const margin = { top: 28, right: 24, bottom: 28, left: 24 }
  const current = EVENTS[active]!
  const lanes: Kind[] = ['extracted', 'reviewed', 'qc']
  return (
    <>
      <Legend items={lanes.map((k) => KINDS[k])} />
      <Chart
        label="Timeline of this paper's review events"
        height={130}
        margin={margin}
      >
        {({ width, height: h }) => {
          const x = scaleLinear(
            [ms('2026-01-01'), ms('2026-03-31')],
            [0, width],
          )
          x.ticks = () => ['2026-01-01', '2026-02-01', '2026-03-01'].map(ms)
          return (
            <>
              <AxisBottom
                scale={x}
                height={h}
                format={(v) =>
                  new Date(v).toLocaleDateString('en-GB', {
                    month: 'short',
                    timeZone: 'UTC',
                  })
                }
              />
              {EVENTS.map((e, i) => {
                const k = KINDS[e.kind]
                const cy = (lanes.indexOf(e.kind) + 0.5) * (h / lanes.length)
                return (
                  <g
                    key={e.date}
                    className="cx-event"
                    {...markProps(i, `${day(e.date)}, ${k.label}: ${e.what}`)}
                  >
                    <circle
                      className="cx-hit"
                      cx={x(ms(e.date))}
                      cy={cy}
                      r={14}
                    />
                    <PointMark
                      x={x(ms(e.date))}
                      y={cy}
                      shape={k.shape}
                      size={11}
                      color={k.color}
                    />
                  </g>
                )
              })}
            </>
          )
        }}
      </Chart>
      <p className="cx-readout" aria-hidden>
        <strong>
          {day(current.date)}, {KINDS[current.kind].label}
        </strong>
        : {current.what}
      </p>
    </>
  )
}

function TimelineTable() {
  return (
    <table className="cx-table">
      <caption>This paper’s review history</caption>
      <thead>
        <tr>
          <th scope="col">Date</th>
          <th scope="col">Event</th>
          <th scope="col">What happened</th>
        </tr>
      </thead>
      <tbody>
        {EVENTS.map((e) => (
          <tr key={e.date}>
            <th scope="row">{day(e.date)}</th>
            <td>{KINDS[e.kind].label}</td>
            <td>{e.what}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// ---------------------------------------------------------------- Colour check

function ColourCheck() {
  return (
    <details className="cx-check">
      <summary>Series colour check</summary>
      <p className="note">
        The dataviz validator, run on the brand’s tokens. Its results, copied
        here:
      </p>
      <table className="cx-table">
        <thead>
          <tr>
            <th scope="col">Series set</th>
            <th scope="col">Light</th>
            <th scope="col">Dark</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">blue-mid, purple-mid, gold-bold (used here)</th>
            <td>Pass; gold below 3:1, so labels or a table are required</td>
            <td>Gold a little too light (L 0.68)</td>
          </tr>
          <tr>
            <th scope="row">blue-bold, purple-mid, gold-bold</th>
            <td>Fail: blue-bold too dark and greyish for a series</td>
            <td>n/a</td>
          </tr>
          <tr>
            <th scope="row">The tints (blue-mid, lavender, sand) in dark</th>
            <td>n/a</td>
            <td>Fail: too light, and lavender and sand look alike</td>
          </tr>
        </tbody>
      </table>
      <p className="note">
        So the brand has one series colour today (<code>--mc-series</code>) and
        no validated set of three. Shapes carry identity meanwhile.
      </p>
    </details>
  )
}

// ---------------------------------------------------------------- Rules

function Rules() {
  return (
    <table className="cx-rules">
      <caption>Where should charts come from?</caption>
      <thead>
        <tr>
          <th scope="col"></th>
          <th scope="col">The library ships</th>
          <th scope="col">A project writes</th>
          <th scope="col">Cost to the library</th>
          <th scope="col">Risk</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">A · Primitives</th>
          <td>
            Scales, a sized frame, an axis, point and interval marks, a legend,
            keyboard focus over marks, and the series colours
          </td>
          <td>Each chart, about 80 lines composed from the parts</td>
          <td>Medium, once; small after</td>
          <td>
            Primitives too thin for some chart, and projects reach past them
          </td>
        </tr>
        <tr>
          <th scope="row">B · Finished charts</th>
          <td>A few whole charts: ForestPlot, Timeline</td>
          <td>Only data and props</td>
          <td>Small per chart, but every new chart is a library request</td>
          <td>Props grow until each chart is its own framework</td>
        </tr>
        <tr>
          <th scope="row">C · Rules only</th>
          <td>Series tokens and written accessibility rules</td>
          <td>Everything, with any chart library</td>
          <td>Least</td>
          <td>
            Every project looks and behaves differently; keyboard and table
            fallbacks get skipped
          </td>
        </tr>
      </tbody>
    </table>
  )
}
