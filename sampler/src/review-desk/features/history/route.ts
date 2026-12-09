import { z } from 'zod'
import { feature } from '../../feature'
import { meQuery } from '../../server/people'
import History from './components/History'
import { historyQuery } from './data/history'

export const historyRoute = feature({
  component: History,
  /** `?thread=…`: the thread a link points to. */
  search: z.object({ thread: z.string().optional().catch(undefined) }),
  loader: ({ context: { queryClient }, params }) =>
    Promise.all([
      queryClient.ensureQueryData(historyQuery(params.topic!)),
      queryClient.ensureQueryData(meQuery),
    ]),
})
