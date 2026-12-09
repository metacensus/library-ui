import { feature, noSearch } from '../../feature'
import Report from './components/Report'
import { reportQuery } from './data/report'

export const reportRoute = feature({
  component: Report,
  search: noSearch,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(reportQuery(params.topic!)),
})
