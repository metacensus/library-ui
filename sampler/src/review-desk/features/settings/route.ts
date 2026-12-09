import { feature, noSearch } from '../../feature'
import Settings from './components/Settings'
import { notifyQuery } from './data/notify'

export const settingsRoute = feature({
  component: Settings,
  search: noSearch,
  loader: ({ context }) => context.queryClient.ensureQueryData(notifyQuery),
})
