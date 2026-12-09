import { feature, noSearch } from '../../feature'
import { reportQuery } from '../report/data/report'
import Audit from './components/Audit'

export const auditRoute = feature({
  component: Audit,
  search: noSearch,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(reportQuery(params.topic!)),
})
