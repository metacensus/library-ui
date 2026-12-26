import { LoadingState } from '@metacensus/library-ui'
import Screen from '../../../Screen'
import { HeaderSkeleton, TabsSkeleton } from '../../../skeletons'

/** A topic while its loader runs: its header under the Topics crumb, its six
 *  tabs, and the tab's lines. */
export default function TopicPending() {
  return (
    <Screen id="pending">
      <HeaderSkeleton crumb />
      <TabsSkeleton count={6} />
      <LoadingState label="Loading the topic" />
    </Screen>
  )
}
