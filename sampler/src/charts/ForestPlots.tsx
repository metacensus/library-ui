import {
  ForestPlot,
  forestDomain,
  type ForestRow,
} from '@metacensus/library-ui'

// Fictional trials: no real results.
const row = (
  key: string,
  label: string,
  estimate: number,
  low: number,
  high: number,
  weight: number,
): ForestRow => ({ key, label, estimate, low, high, weight })

const SEVERE: ForestRow[] = [
  row('north', 'North trial', 0.62, 0.41, 0.94, 0.31),
  row('south', 'South trial', 0.81, 0.55, 1.2, 0.27),
  row('east', 'East trial', 0.45, 0.12, 1.7, 0.08),
  row('west', 'West trial', 1.1, 0.72, 1.68, 0.34),
]
const POOLED = {
  key: 'pooled',
  label: 'Pooled',
  estimate: 0.76,
  low: 0.58,
  high: 0.99,
}
const MILD: ForestRow[] = [
  row('north', 'North trial', 0.9, 0.7, 1.16, 0.4),
  row('west', 'West trial', 1.35, 0.9, 2.02, 0.35),
  row('central', 'Central trial', 6.2, 1.4, 27, 0.25),
]
const ORDER = ['north', 'south', 'east', 'west', 'central']

/** One forest plot: the pooled estimate a diamond, with its prediction interval beneath. */
export function Single() {
  return (
    <ForestPlot
      label="Risk ratio of severe toxicity, by trial"
      measure="RR"
      level={95}
      studies={SEVERE}
      pooled={{ ...POOLED, prediction: [0.38, 1.5] }}
    />
  )
}

/** Two plots on one domain and one order: a trial missing from one is left out. */
export function Pair() {
  const domain = forestDomain({}, SEVERE, MILD, [POOLED])
  return (
    <div style={{ display: 'grid', gap: '2rem' }}>
      <ForestPlot
        label="Risk ratio of severe toxicity, by trial"
        measure="RR"
        level={95}
        studies={SEVERE}
        pooled={POOLED}
        domain={domain}
        order={ORDER}
      />
      <ForestPlot
        label="Risk ratio of mild toxicity, by trial"
        measure="RR"
        level={95}
        studies={MILD}
        domain={domain}
        order={ORDER}
      />
    </div>
  )
}

/** A linear scale: a difference in means, its reference line at 0. */
export function Linear() {
  return (
    <ForestPlot
      label="Difference in pain score, by trial"
      measure="MD"
      scale="linear"
      studies={[
        row('a', 'Trial A', -1.2, -2.4, 0, 0.5),
        row('b', 'Trial B', 0.3, -0.9, 1.5, 0.5),
      ]}
    />
  )
}

/** `format` writes every number to one decimal; `renderValue` wraps each printed value in a link. */
export function Written() {
  return (
    <ForestPlot
      label="Risk ratio of any toxicity, by trial"
      measure="RR"
      level={95}
      studies={SEVERE}
      pooled={POOLED}
      format={(n, column) =>
        column === 'weight' ? `${Math.round(n * 100)}%` : n.toFixed(1)
      }
      renderValue={(key, column, text) => (
        <a href={`#${key}-${column}`}>{text}</a>
      )}
    />
  )
}
