import { ErrorState } from '@metacensus/library-ui'
import { useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import Screen from '../../../Screen'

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
