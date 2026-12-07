import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import type { Choice, Topic } from '../../../server/model'
import { stageOf, tally } from '../../../server/rules'

export const votesQuery = (id: Topic['id']) =>
  queryOptions({
    queryKey: key('topics', id, 'votes'),
    queryFn: () =>
      read((db) => {
        const topic = db.topics.find((t) => t.id === id)
        if (!topic) return undefined
        const votes = db.votes.filter((v) => v.topic === id)
        return {
          motion: topic.motion,
          stage: stageOf(topic),
          me: db.me,
          mine: votes.find((v) => v.by === db.me)?.choice as Choice | undefined,
          tally: tally(db, id),
          voters: votes.map((v) => ({
            id: v.by,
            name: db.people.find((p) => p.id === v.by)!.name,
            choice: v.choice,
          })),
        }
      }),
  })
