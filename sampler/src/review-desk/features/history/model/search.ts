import { z } from 'zod'

/** `#/topics/:t/history?thread=…`: the thread a link points to. */
export const historySearch = z.object({
  thread: z.string().optional().catch(undefined),
})
