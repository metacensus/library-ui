import { LoadingState, Skeleton } from '@metacensus/library-ui'
import Screen from '../../../Screen'
import { HeaderSkeleton } from '../../../skeletons'

/** The report while its loader runs: its header, the stages' bar, and the
 *  prose's lines. */
export default function ReportPending() {
  return (
    <Screen id="pending">
      <HeaderSkeleton crumb description={false} />
      <Skeleton shape="block" height="3.5rem" />
      <LoadingState label="Loading the report" shape="lines" count={8} />
    </Screen>
  )
}
