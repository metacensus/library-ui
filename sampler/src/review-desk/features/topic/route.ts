import { feature, noSearch } from '../../feature'
import Evidence from './components/Evidence'
import Overview from './components/Overview'
import Papers from './components/Papers'
import TabPending, { RowsPending } from './components/TabPending'
import TopicPage from './components/TopicPage'
import TopicPending from './components/TopicPending'
import Votes from './components/Votes'
import { overviewQuery } from './data/overview'
import { papersQuery } from './data/papers'
import { readingsQuery } from './data/readings'
import { sourcesQuery } from './data/sources'
import { topicQuery } from './data/topic'
import { votesQuery } from './data/votes'

export const topicRoute = feature({
  component: TopicPage,
  pendingComponent: TopicPending,
  search: noSearch,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(topicQuery(params.topic!)),
})
export const overviewRoute = feature({
  component: Overview,
  pendingComponent: TabPending,
  search: noSearch,
  loader: ({ context: { queryClient }, params }) => {
    // The places fill in as they arrive; the state holds the screen.
    void queryClient.prefetchQuery(sourcesQuery(params.topic!))
    return queryClient.ensureQueryData(overviewQuery(params.topic!))
  },
})
export const papersRoute = feature({
  component: Papers,
  pendingComponent: RowsPending,
  search: noSearch,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(papersQuery(params.topic!)),
})
export const evidenceRoute = feature({
  component: Evidence,
  pendingComponent: TabPending,
  search: noSearch,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(readingsQuery(params.topic!)),
})
export const votesRoute = feature({
  component: Votes,
  pendingComponent: TabPending,
  search: noSearch,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(votesQuery(params.topic!)),
})
