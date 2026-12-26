import {
  Button,
  ErrorState,
  LoadingState,
  PageHeader,
  StatusChip,
  Tabs,
} from '@metacensus/library-ui'
import { useQuery } from '@tanstack/react-query'
import {
  getRouteApi,
  Outlet,
  useLinkProps,
  useMatchRoute,
} from '@tanstack/react-router'
import { link } from '../../../link'
import Missing from '../../../Missing'
import Screen from '../../../Screen'
import { STAGES } from '../../../server/model'
import { stageOf } from '../../../server/rules'
import { topicQuery } from '../data/topic'
import { waitingQuery } from '../data/waiting'

const route = getRouteApi('/topics/$topic')

/** A topic's heading and tabs, in the order its work runs, each counting
 *  what waits behind it; over the tab its address names. */
export default function TopicPage() {
  const params = route.useParams()
  const matches = useMatchRoute()
  const topics = link(useLinkProps({ to: '/topics' }))
  const report = link(useLinkProps({ to: '/topics/$topic/report', params }))
  const counted = (count = 0, one: string, many: string) =>
    count ? { count, countLabel: `${count} ${count === 1 ? one : many}` } : {}
  const { data: waiting } = useQuery(waitingQuery(params.topic))
  const tabs = [
    {
      ...link(useLinkProps({ to: '/topics/$topic', params })),
      to: '/topics/$topic',
      label: 'Overview',
    },
    {
      ...link(useLinkProps({ to: '/topics/$topic/protocol', params })),
      to: '/topics/$topic/protocol',
      label: 'Protocol',
    },
    {
      ...link(useLinkProps({ to: '/topics/$topic/papers', params })),
      to: '/topics/$topic/papers',
      label: 'Papers',
      ...counted(
        waiting?.disagreements,
        'open disagreement',
        'open disagreements',
      ),
    },
    {
      ...link(useLinkProps({ to: '/topics/$topic/evidence', params })),
      to: '/topics/$topic/evidence',
      label: 'Evidence',
    },
    {
      ...link(useLinkProps({ to: '/topics/$topic/votes', params })),
      to: '/topics/$topic/votes',
      label: 'Votes',
      ...counted(waiting?.vote, 'vote to cast', 'votes to cast'),
    },
    {
      ...link(useLinkProps({ to: '/topics/$topic/discussion', params })),
      to: '/topics/$topic/discussion',
      label: 'Discussion',
      ...counted(waiting?.threads, 'open thread', 'open threads'),
    },
  ] as const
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
        breadcrumb={[{ ...topics, label: 'Topics' }]}
        title={topic.title}
        status={<StatusChip tone={stage.tone}>{stage.label}</StatusChip>}
        description={topic.question}
        secondaryActions={
          <Button variant="secondary" {...report.linkProps} href={report.href}>
            Read the report
          </Button>
        }
      />
      <Tabs
        label="Topic"
        links={tabs.map(({ to, ...tab }) => ({
          ...tab,
          current: Boolean(matches({ to, params })),
        }))}
      />
      <Outlet />
    </Screen>
  )
}
