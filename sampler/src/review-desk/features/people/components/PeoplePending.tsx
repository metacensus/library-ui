import { LoadingState } from '@metacensus/library-ui'
import Screen from '../../../Screen'
import { HeaderSkeleton } from '../../../skeletons'

/** People while its loader runs: its header, and a grid of cards. */
export default function PeoplePending() {
  return (
    <Screen id="pending">
      <HeaderSkeleton />
      <LoadingState label="Loading people" shape="cards" count={6} />
    </Screen>
  )
}
