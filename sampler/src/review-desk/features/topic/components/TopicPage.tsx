import {
  Button,
  ErrorState,
  LoadingState,
  PageHeader,
  StatusChip,
  Tabs,
} from '@metacensus/library-ui'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Outlet, useMatchRoute } from '@tanstack/react-router'
import { useHref } from '../../../href'
import Missing from '../../../Missing'
import Screen from '../../../Screen'
import { STAGES } from '../../../server/model'
import { stageOf } from '../../../server/rules'
import { topicQuery } from '../data/topic'

const route = getRouteApi('/topics/$topic')

const TABS = [
  { to: '/topics/$topic', label: 'Summary' },
  { to: '/topics/$topic/evidence', label: 'Evidence' },
  { to: '/topics/$topic/votes', label: 'Votes' },
  { to: '/topics/$topic/protocol', label: 'Protocol' },
  { to: '/topics/$topic/history', label: 'History' },
] as const

/** A topic's heading and tabs, over the tab its address names. */
export default function TopicPage() {
  const params = route.useParams()
  const href = useHref()
  const matches = useMatchRoute()
  const {
    data: topic,
    isPending,
    isError,
    refetch,
  } = useQuery(topicQuery(params.topic))

  // Its loader has the topic first, so these show only while it reloads.
  if (isPending || isError) {
    return (
      <Screen id="topic">
        {isPending ? (
          <LoadingState label="Loading the topic" />
        ) : (
          <ErrorState onRetry={() => refetch()}>
            The topic did not load.
          </ErrorState>
        )}
      </Screen>
    )
  }
  if (!topic) return <Missing />
  const stage = STAGES[stageOf(topic)]
  return (
    <Screen id="topic">
      <PageHeader
        breadcrumb={[{ href: href({ to: '/topics' }), label: 'Topics' }]}
        title={topic.title}
        status={<StatusChip tone={stage.tone}>{stage.label}</StatusChip>}
        description={topic.question}
        actions={
          <>
            <Button
              variant="secondary"
              href={href({ to: '/topics/$topic/report', params })}
            >
              Report
            </Button>
            <Button
              variant="secondary"
              href={href({ to: '/topics/$topic/audit', params })}
            >
              Audit
            </Button>
          </>
        }
      />
      <Tabs
        label="Topic"
        links={TABS.map(({ to, label }) => ({
          href: href({ to, params }),
          label,
          current: Boolean(matches({ to, params })),
        }))}
      />
      <Outlet />
    </Screen>
  )
}
