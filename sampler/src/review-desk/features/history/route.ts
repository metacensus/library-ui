import { z } from 'zod'
import { feature } from '../../feature'
import History from './components/History'

export const historyRoute = feature({
  component: History,
  /** `?thread=…`: the thread a link points to. */
  search: z.object({ thread: z.string().optional().catch(undefined) }),
})
