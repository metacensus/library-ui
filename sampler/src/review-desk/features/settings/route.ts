import { feature, noSearch } from '../../feature'
import Settings from './components/Settings'
import SettingsPending from './components/SettingsPending'
import { notifyQuery } from './data/notify'

export const settingsRoute = feature({
  component: Settings,
  pendingComponent: SettingsPending,
  search: noSearch,
  loader: ({ context }) => context.queryClient.ensureQueryData(notifyQuery),
})
