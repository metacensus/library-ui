import Screen from '../../../Screen'
import { HeaderSkeleton, SplitSkeleton } from '../../../skeletons'
import './Paper.css'

/** A paper while its loader runs: its header under the topic's crumbs, and
 *  the paper beside the work on it. */
export default function PaperPending() {
  return (
    <Screen id="pending">
      <HeaderSkeleton crumb />
      <SplitSkeleton className="paper-layout" />
    </Screen>
  )
}
