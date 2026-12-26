import { ErrorState } from '@metacensus/library-ui'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** An ErrorState whose retry runs for a moment and fails again: its Button is
 *  pending while it runs; the technical message sits behind Details. */
export default function Retry() {
  return (
    <ErrorState
      title="The papers did not load"
      onRetry={() => wait(1500)}
      details="GET /api/papers: 503 Service Unavailable"
    >
      The server did not answer. Each retry runs for a moment and fails again.
    </ErrorState>
  )
}
