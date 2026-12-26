import { z } from 'zod'
import { feature } from '../../feature'
import { STAGES, type Stage } from '../../server/model'
import Topics from './components/Topics'

const stage = z.enum(Object.keys(STAGES) as [Stage, ...Stage[]])

export const topicsRoute = feature({
  component: Topics,
  /** `?q=…&stage=…`: the words sought, and the stages shown, one or a list;
   *  a value the list cannot use is dropped. */
  search: z.object({
    q: z.string().optional().catch(undefined),
    stage: z
      .union([stage.transform((one) => [one]), z.array(stage)])
      .optional()
      .catch(undefined),
  }),
})
