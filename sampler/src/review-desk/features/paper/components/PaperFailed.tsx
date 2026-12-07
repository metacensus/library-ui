import { ErrorState } from '@metacensus/library-ui'
import { useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import Screen from '../../../Screen'

/** A paper that did not load, or has no PDF: its error says which, and retry
 *  asks again. */
export default function PaperFailed({ error }: ErrorComponentProps) {
  const router = useRouter()
  return (
    <Screen id="paper">
      <ErrorState onRetry={() => void router.invalidate()}>
        {error instanceof Error ? error.message : 'The paper did not load.'}
      </ErrorState>
    </Screen>
  )
}
