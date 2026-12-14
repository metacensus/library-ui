import { feature, noSearch } from '../../feature'
import Evidence from './components/Evidence'
import Summary from './components/Summary'
import TopicPage from './components/TopicPage'
import Votes from './components/Votes'
import { readingsQuery } from './data/readings'
import { readsQuery } from './data/reads'
import { sourcesQuery } from './data/sources'
import { summaryQuery } from './data/summary'
import { topicQuery } from './data/topic'
import { votesQuery } from './data/votes'

export const topicRoute = feature({
  component: TopicPage,
  search: noSearch,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(topicQuery(params.topic!)),
})
export const summaryRoute = feature({
  component: Summary,
  search: noSearch,
  loader: ({ context: { queryClient }, params }) => {
    // The places fill in as they arrive; the state holds the screen.
    void queryClient.prefetchQuery(sourcesQuery(params.topic!))
    return queryClient.ensureQueryData(summaryQuery(params.topic!))
  },
})
export const evidenceRoute = feature({
  component: Evidence,
  search: noSearch,
  loader: ({ context: { queryClient }, params }) =>
    Promise.all([
      queryClient.ensureQueryData(readingsQuery(params.topic!)),
      queryClient.ensureQueryData(readsQuery(params.topic!)),
    ]),
})
export const votesRoute = feature({
  component: Votes,
  search: noSearch,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(votesQuery(params.topic!)),
})
