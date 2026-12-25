import { Button, EmptyState, Tree } from '@metacensus/library-ui'
import { useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi, useRouter } from '@tanstack/react-router'
import type { MouseEvent } from 'react'
import Screen from '../../../Screen'
import { effectsOf } from '../data/effects'
import { readingsQuery } from '../data/readings'
import { readsQuery } from '../data/reads'
import ForestPlot from './ForestPlot'

const route = getRouteApi('/topics/$topic')

/** A paper's address under the topic, routed on a plain click. The Tree asks
 *  for each link from an accessor, where no hook runs, so the router builds
 *  them. */
function usePaperLink(topic: string) {
  const router = useRouter()
  return (paper: string) => {
    const to = {
      to: '/topics/$topic/papers/$paper',
      params: { topic, paper },
    } as const
    return {
      href: router.history.createHref(router.buildLocation(to).publicHref),
      linkProps: {
        onClick: (e: MouseEvent<HTMLAnchorElement>) => {
          const plain = !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
          if (e.defaultPrevented || e.button !== 0 || !plain) return
          e.preventDefault()
          void router.navigate(to)
        },
      },
    }
  }
}

export default function Evidence() {
  const { topic } = route.useParams()
  const { data } = useSuspenseQuery(readingsQuery(topic))
  const { data: reads } = useSuspenseQuery(readsQuery(topic))
  const toPaper = usePaperLink(topic)
  if (!data || !reads) return null
  const { effects, left } = effectsOf(data)
  const first = left[0] && { ...left[0].paper, ...toPaper(left[0].paper.id) }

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
          <ul>
            {left.map(({ paper, reason }) => (
              <li key={paper.id}>
                {paper.cite}: {reason}
              </li>
            ))}
          </ul>
        </>
      )}
      {reads.length > 0 && (
        <>
          <h2>What each paper has read</h2>
          <Tree
            label="What each paper has read"
            nodes={reads}
            nodeKey={(n) => n.key}
            nodeLabel={(n) => n.label}
            nodeChildren={(n) => n.children}
            nodeLink={(n) => (n.children ? undefined : toPaper(n.paper))}
          />
        </>
      )}
    </Screen>
  )
}
