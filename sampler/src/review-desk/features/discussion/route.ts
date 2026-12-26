import { z } from 'zod'
import { feature } from '../../feature'
import { meQuery } from '../../server/people'
import Discussion from './components/Discussion'
import DiscussionPending from './components/DiscussionPending'
import { discussionQuery } from './data/discussion'

export const discussionRoute = feature({
  component: Discussion,
  pendingComponent: DiscussionPending,
  /** `?thread=…`: the thread a link points to. */
  search: z.object({ thread: z.string().optional().catch(undefined) }),
  loader: ({ context: { queryClient }, params }) =>
    Promise.all([
      queryClient.ensureQueryData(discussionQuery(params.topic!)),
      queryClient.ensureQueryData(meQuery),
    ]),
})
