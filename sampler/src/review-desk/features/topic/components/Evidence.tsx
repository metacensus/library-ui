import { EmptyState } from '@metacensus/library-ui'
import { useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import Screen from '../../../Screen'
import { effectsOf } from '../data/effects'
import { readingsQuery } from '../data/readings'
import ForestPlot from './ForestPlot'

const route = getRouteApi('/topics/$topic')

export default function Evidence() {
  const { topic } = route.useParams()
  const { data } = useSuspenseQuery(readingsQuery(topic))
  if (!data) return null
  const { effects, left } = effectsOf(data)

  return (
    <Screen id="evidence">
      <h2>Odds ratio by paper</h2>
      {effects.length > 0 ? (
        <ForestPlot effects={effects} topic={topic} />
      ) : (
        <EmptyState title="Nothing to compare yet">
          No paper has an agreed odds ratio and interval.
        </EmptyState>
      )}
      {effects.length > 0 && left.length > 0 && (
        <>
          <h2>Not plotted</h2>
          <ul>
            {left.map(({ paper, reason }) => (
              <li key={paper.id}>
                {paper.cite}: {reason}
              </li>
            ))}
          </ul>
        </>
      )}
    </Screen>
  )
}
