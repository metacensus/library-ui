import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import type { Topic } from '../../../server/model'
import {
  eligibleVoters,
  openDisagreements,
  openThreads,
  stageOf,
} from '../../../server/rules'

/** What waits behind each of a topic's tabs: its open disagreements, the
 *  person's vote while one is open, theirs to cast and not cast, and its
 *  open threads. */
export const waitingQuery = (id: Topic['id']) =>
  queryOptions({
    queryKey: key('topics', id, 'waiting'),
    queryFn: () =>
      read((db) => {
        const topic = db.topics.find((t) => t.id === id)
        if (!topic) return undefined
        const voted = db.votes.some((v) => v.topic === id && v.by === db.me)
        const mayVote = eligibleVoters(db, id).some((p) => p.id === db.me)
        return {
          disagreements: openDisagreements(db, id).length,
          vote: stageOf(topic) === 'voting' && mayVote && !voted ? 1 : 0,
          threads: openThreads(db, id).length,
        }
      }),
  })
