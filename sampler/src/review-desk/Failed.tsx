import { ErrorState } from '@metacensus/library-ui'
import { useRouter } from '@tanstack/react-router'
import Screen from './Screen'

/** A route whose loader failed: retry runs the loaders again. */
export default function Failed() {
  const router = useRouter()
  return (
    <Screen id="failed">
      <ErrorState onRetry={() => void router.invalidate()}>
        This screen did not load.
      </ErrorState>
    </Screen>
  )
}
