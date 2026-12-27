import { feature, noSearch } from '../../feature'
import { reportQuery } from '../report/data/report'
import Audit from './components/Audit'
import AuditPending from './components/AuditPending'

export const auditRoute = feature({
  component: Audit,
  pendingComponent: AuditPending,
  search: noSearch,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(reportQuery(params.topic!)),
})
