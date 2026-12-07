import { PointMark, type Series, type Shape } from './marks.js'

/** A chart's key, in HTML: each series' shape in its colour beside its words. */
export function Legend({
  items,
  label = 'Legend',
}: {
  items: { label: string; series: Series; shape: Shape }[]
  label?: string
}) {
  return (
    <ul role="list" aria-label={label} className="mc-chart-legend">
      {items.map((item) => (
        <li key={item.label}>
          <svg viewBox="-8 -8 16 16" aria-hidden="true">
            <PointMark x={0} y={0} shape={item.shape} series={item.series} />
          </svg>
          {item.label}
        </li>
      ))}
    </ul>
  )
}
