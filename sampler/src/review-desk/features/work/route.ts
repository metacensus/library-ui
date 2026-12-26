import { feature, noSearch } from '../../feature'
import Work from './components/Work'
import WorkPending from './components/WorkPending'
import { workQuery } from './data/work'

export const workRoute = feature({
  component: Work,
  pendingComponent: WorkPending,
  search: noSearch,
  loader: ({ context }) => context.queryClient.ensureQueryData(workQuery),
})
