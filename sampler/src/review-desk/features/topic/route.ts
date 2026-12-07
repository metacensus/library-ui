import { feature, noSearch } from '../../feature'
import Evidence from './components/Evidence'
import Summary from './components/Summary'
import TopicPage from './components/TopicPage'
import Votes from './components/Votes'
import { topicQuery } from './data/topic'

export const topicRoute = feature({
  component: TopicPage,
  search: noSearch,
  // Holds the address until the topic is there; a failure shows the router's
  // ErrorState, whose retry loads it again.
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(topicQuery(params.topic!)),
})
export const summaryRoute = feature({ component: Summary, search: noSearch })
export const evidenceRoute = feature({ component: Evidence, search: noSearch })
export const votesRoute = feature({ component: Votes, search: noSearch })
