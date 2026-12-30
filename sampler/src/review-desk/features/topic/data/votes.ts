import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import type { Topic } from '../../../server/model'
import { eligibleVoters, stageOf, tally } from '../../../server/rules'

/** A topic's motion, its stage, the person's vote, the tally, how many may
 *  vote, and each voter in the people's order, so a changed vote keeps its
 *  row. */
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
          mine: votes.find((v) => v.by === db.me)?.choice,
          tally: tally(db, id),
          eligible: eligibleVoters(db, id).length,
          voters: db.people.flatMap((p) => {
            const vote = votes.find((v) => v.by === p.id)
            return vote ? [{ id: p.id, name: p.name, choice: vote.choice }] : []
          }),
        }
      }),
  })
