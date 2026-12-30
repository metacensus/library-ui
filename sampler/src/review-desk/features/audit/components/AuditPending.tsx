import Screen from '../../../Screen'
import { HeaderSkeleton, SplitSkeleton } from '../../../skeletons'
import './Audit.css'

/** The audit while its loader runs: its header, and the claims beside the
 *  paper. */
export default function AuditPending() {
  return (
    <Screen id="pending">
      <HeaderSkeleton crumb />
      <SplitSkeleton className="review-desk-audit" />
    </Screen>
  )
}
