import { z } from 'zod'
import { STAGES, type Stage } from '../../../server/model'

/** `#/topics?q=…&stage=…`: the words sought, and the stage shown. A value
 *  the list cannot use is dropped. */
export const topicsSearch = z.object({
  q: z.string().optional().catch(undefined),
  stage: z
    .enum(Object.keys(STAGES) as [Stage, ...Stage[]])
    .optional()
    .catch(undefined),
})
