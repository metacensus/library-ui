import { feature, noSearch } from '../../feature'
import People from './components/People'
import { contributorsQuery } from './data/contributors'

export const peopleRoute = feature({
  component: People,
  search: noSearch,
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(contributorsQuery),
})
