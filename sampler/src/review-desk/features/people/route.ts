import { feature, noSearch } from '../../feature'
import People from './components/People'
import PeoplePending from './components/PeoplePending'
import { contributorsQuery } from './data/contributors'

export const peopleRoute = feature({
  component: People,
  pendingComponent: PeoplePending,
  search: noSearch,
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(contributorsQuery),
})
