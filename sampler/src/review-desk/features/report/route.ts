import { feature, noSearch } from '../../feature'
import { meQuery } from '../../server/people'
import Report from './components/Report'
import ReportPending from './components/ReportPending'
import { reportQuery } from './data/report'

export const reportRoute = feature({
  component: Report,
  pendingComponent: ReportPending,
  search: noSearch,
  loader: ({ context: { queryClient }, params }) =>
    Promise.all([
      queryClient.ensureQueryData(reportQuery(params.topic!)),
      queryClient.ensureQueryData(meQuery),
    ]),
})
