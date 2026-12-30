import { LoadingState, Skeleton } from '@metacensus/library-ui'
import Screen from '../../../Screen'
import { HeaderSkeleton } from '../../../skeletons'

/** Your work while its loader runs: its header, the count's line, the
 *  stages' strip, and a grid of step cards. */
export default function WorkPending() {
  return (
    <Screen id="pending">
      <HeaderSkeleton />
      <Skeleton width="10rem" className="review-desk-skeleton-text" />
      <Skeleton shape="block" height="4.5rem" />
      <LoadingState label="Loading your work" shape="cards" count={6} />
    </Screen>
  )
}
