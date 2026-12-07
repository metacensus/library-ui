import { z } from 'zod'
import { feature } from '../../feature'
import { STAGES, type Stage } from '../../server/model'
import Topics from './components/Topics'

export const topicsRoute = feature({
  component: Topics,
  /** `?q=…&stage=…`: the words sought, and the stage shown; a value the list
   *  cannot use is dropped. */
  search: z.object({
    q: z.string().optional().catch(undefined),
    stage: z
      .enum(Object.keys(STAGES) as [Stage, ...Stage[]])
      .optional()
      .catch(undefined),
  }),
})
