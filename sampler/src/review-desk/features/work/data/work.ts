import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import { STAGES, type Db, type Stage } from '../../../server/model'
import { nextSteps, stageOf } from '../../../server/rules'

const workOf = (db: Db) => {
  const stages = Object.fromEntries(
    Object.keys(STAGES).map((stage) => [stage, 0]),
  ) as Record<Stage, number>
  for (const topic of db.topics) stages[stageOf(topic)]++
  return {
    steps: nextSteps(db, db.me).map((step) => {
      const topic = db.topics.find((t) => t.id === step.topic)!
      return { ...step, title: topic.title, stage: stageOf(topic) }
    }),
    stages,
  }
}

/** A step waiting on the person, with its topic's title and stage. */
export type WorkStep = ReturnType<typeof workOf>['steps'][number]

/** The steps waiting on the person using the desk, and how many topics stand
 *  at each stage. */
export const workQuery = queryOptions({
  queryKey: key('work'),
  queryFn: () => read(workOf),
})
