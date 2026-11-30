import { useEffect, useRef, useState } from 'react'
import { ErrorState, LoadingState } from '@metacensus/library-ui'

export default function Retry() {
  const [loading, setLoading] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  if (loading) return <LoadingState label="Loading papers" />
  return (
    <ErrorState
      title="The papers did not load"
      onRetry={() => {
        setLoading(true)
        timer.current = setTimeout(() => setLoading(false), 1500)
      }}
    >
      The server did not answer. Each retry loads for a moment and fails again.
    </ErrorState>
  )
}
