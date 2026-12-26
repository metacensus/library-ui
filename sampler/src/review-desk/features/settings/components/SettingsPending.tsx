import { LoadingState } from '@metacensus/library-ui'
import Screen from '../../../Screen'
import { HeaderSkeleton } from '../../../skeletons'

/** Settings while their loader runs: its header and its three cards. */
export default function SettingsPending() {
  return (
    <Screen id="pending">
      <HeaderSkeleton />
      <LoadingState label="Loading settings" shape="cards" count={3} />
    </Screen>
  )
}
