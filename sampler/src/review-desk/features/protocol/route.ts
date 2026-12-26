import { feature, noSearch } from '../../feature'
import { meQuery } from '../../server/people'
import TabPending from '../topic/components/TabPending'
import Protocol from './components/Protocol'
import { protocolQuery } from './data/protocol'

export const protocolRoute = feature({
  component: Protocol,
  pendingComponent: TabPending,
  search: noSearch,
  loader: ({ context: { queryClient }, params }) =>
    Promise.all([
      queryClient.ensureQueryData(protocolQuery(params.topic!)),
      queryClient.ensureQueryData(meQuery),
    ]),
})
