import { feature, noSearch } from '../../feature'
import Evidence from './components/Evidence'
import Summary from './components/Summary'
import TopicPage from './components/TopicPage'
import Votes from './components/Votes'
import { topicQuery } from './data/topic'

export const topicRoute = feature({
  component: TopicPage,
  search: noSearch,
  // Starts the topic's load as the address changes; TopicPage shows its state.
  loader: ({ context, params }) => {
    void context.queryClient.prefetchQuery(topicQuery(params.topic!))
  },
})
export const summaryRoute = feature({ component: Summary, search: noSearch })
export const evidenceRoute = feature({ component: Evidence, search: noSearch })
export const votesRoute = feature({ component: Votes, search: noSearch })
