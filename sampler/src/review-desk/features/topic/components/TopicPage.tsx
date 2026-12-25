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

const route = getRouteApi('/topics/$topic')

/** A topic's heading and tabs, over the tab its address names. */
export default function TopicPage() {
  const params = route.useParams()
  const matches = useMatchRoute()
  const topics = link(useLinkProps({ to: '/topics' }))
  const report = link(useLinkProps({ to: '/topics/$topic/report', params }))
  const audit = link(useLinkProps({ to: '/topics/$topic/audit', params }))
  const tabs = [
    {
      ...link(useLinkProps({ to: '/topics/$topic', params })),
      to: '/topics/$topic',
      label: 'Summary',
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
    },
    {
      ...link(useLinkProps({ to: '/topics/$topic/protocol', params })),
      to: '/topics/$topic/protocol',
      label: 'Protocol',
    },
    {
      ...link(useLinkProps({ to: '/topics/$topic/history', params })),
      to: '/topics/$topic/history',
      label: 'History',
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
          <>
            <Button
              variant="secondary"
              {...report.linkProps}
              href={report.href}
            >
              Read the report
            </Button>
            <Button variant="secondary" {...audit.linkProps} href={audit.href}>
              Audit the claims
            </Button>
          </>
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
