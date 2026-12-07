import { LoadingState } from '@metacensus/library-ui'
import Screen from './Screen'

export default function Pending() {
  return (
    <Screen id="pending">
      <LoadingState />
    </Screen>
  )
}
