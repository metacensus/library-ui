import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import { FIELDS, STAGES, type Topic } from '../../../server/model'
import { openDisagreements, openThreads, stageOf } from '../../../server/rules'
import { readingsOf } from './readings'

export const summaryQuery = (id: Topic['id']) =>
  queryOptions({
    queryKey: key('topics', id, 'summary'),
    queryFn: () =>
      read((db) => {
        const topic = db.topics.find((t) => t.id === id)
        if (!topic) return undefined
        const { at } = topic.stages.at(-1)!
        return {
          topic,
          stage: stageOf(topic),
          step: Object.keys(STAGES).indexOf(stageOf(topic)),
          reachedVoting: topic.stages.some((s) => s.stage === 'voting'),
          since: at,
          lead: db.people.find((p) => p.id === topic.lead)!.name,
          papers: readingsOf(db, id)!,
          /** What holds sign-off. */
          threads: openThreads(db, id),
          /** What holds publishing, each named by its paper and field. */
          disagreements: openDisagreements(db, id).map((d) => ({
            id: d.id,
            paper: d.paper,
            name: `${FIELDS[d.field]} in ${db.papers.find((p) => p.id === d.paper)!.cite}`,
          })),
        }
      }),
  })
