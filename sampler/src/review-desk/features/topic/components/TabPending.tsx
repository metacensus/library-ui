import { LoadingState } from '@metacensus/library-ui'

// A tab's own pending state, under the topic's header and tabs, which stay.

/** A tab of prose and controls while its loader runs. */
export default function TabPending() {
  return <LoadingState label="Loading the tab" />
}

/** A tab holding a table while its loader runs. */
export function RowsPending() {
  return <LoadingState label="Loading the papers" shape="rows" count={4} />
}
