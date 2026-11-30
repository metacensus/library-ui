import { useState } from 'react'
import { ErrorState, LoadingState } from '@metacensus/library-ui'

export default function Retry() {
  const [loading, setLoading] = useState(false)
  if (loading) return <LoadingState label="Loading papers" />
  return (
    <ErrorState
      title="The papers did not load"
      onRetry={() => {
        setLoading(true)
        setTimeout(() => setLoading(false), 1500)
      }}
    >
      The server did not answer. Each retry loads for a moment and fails again.
    </ErrorState>
  )
}
