import { LoadingState } from '@metacensus/library-ui'
import Screen from './Screen'

/** A route whose loader is still running. */
export default function Pending() {
  return (
    <Screen id="pending">
      <LoadingState />
    </Screen>
  )
}
