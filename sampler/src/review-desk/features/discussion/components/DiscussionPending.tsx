import { LoadingState, Skeleton } from '@metacensus/library-ui'

/** Discussion while its loader runs, under the topic's tabs: the line that
 *  opens a thread, then the threads, each a card. */
export default function DiscussionPending() {
  return (
    <>
      <Skeleton shape="block" height="2.75rem" />
      <LoadingState label="Loading the discussion" shape="cards" count={2} />
    </>
  )
}
