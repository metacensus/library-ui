import { Button, EmptyState } from '@metacensus/library-ui'
import { useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { useRouted } from '../../../link'
import Screen from '../../../Screen'
import { effectsOf } from '../data/effects'
import { readingsQuery, type PaperReadings } from '../data/readings'
import ForestPlot from './ForestPlot'
import './Topic.css'

const route = getRouteApi('/topics/$topic')

/** What a paper left off the plot needs, as the step that gives it: the
 *  value in dispute settled, or the one not read extracted. */
function stepFor({ readings }: PaperReadings) {
  const ratio = readings['odds-ratio']
  const interval = [readings['ci-low'], readings['ci-high']]
  if (ratio?.value === null) return 'Settle the odds ratio'
  if (interval.some((r) => r?.value === null)) return 'Settle the interval'
  if (!ratio) return 'Extract the odds ratio'
  if (interval.some((r) => !r)) return 'Extract the interval'
  return 'Check the odds ratio and interval'
}

/** The forest plot, then each paper left off it with the step that puts it
 *  on. */
export default function Evidence() {
  const { topic } = route.useParams()
  const { data } = useSuspenseQuery(readingsQuery(topic))
  const routed = useRouted()
  if (!data) return null
  const { effects, left } = effectsOf(data)
  const first = left[0] && {
    ...left[0].paper,
    ...routed({
      to: '/topics/$topic/papers/$paper',
      params: { topic, paper: left[0].paper.id },
    }),
  }

  return (
    <Screen id="evidence">
      <h2>Odds ratio by paper</h2>
      {effects.length > 0 ? (
        <ForestPlot effects={effects} topic={topic} />
      ) : (
        <EmptyState
          title="Nothing to compare yet"
          action={
            first && (
              <Button href={first.href} {...first.linkProps}>
                Open {first.cite}
              </Button>
            )
          }
        >
          No paper has an agreed odds ratio and interval.
        </EmptyState>
      )}
      {left.length > 0 && (
        <>
          <h2>Not plotted</h2>
          <ul className="review-desk-plain review-desk-unplotted">
            {left.map(({ paper }) => (
              <li key={paper.id}>
                <span>{paper.cite}</span>
                <Link
                  to="/topics/$topic/papers/$paper"
                  params={{ topic, paper: paper.id }}
                >
                  {stepFor(data.find((r) => r.paper.id === paper.id)!)}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Screen>
  )
}
