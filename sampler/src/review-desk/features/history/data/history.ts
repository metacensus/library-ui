import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import {
  STAGES,
  type Choice,
  type Thread,
  type Topic,
} from '../../../server/model'
import { nameOf } from '../../../server/people'
import { closed, openThreads } from '../../../server/rules'

/** One thing that happened on a topic, and who did it. */
type Happening = {
  id: string
  at: string
  who: string
  act: string
  /** The thread it is about, which it links to. */
  thread?: Pick<Thread, 'id' | 'about'>
  detail?: string
}

/** A thread with its people named. */
type Discussion = {
  id: Thread['id']
  about: string
  comments: { id: string; who: string; at: string; body: string }[]
  resolved?: { who: string; at: string }
}

const SAID: Record<Choice, string> = {
  for: 'voted for the motion',
  against: 'voted against the motion',
  abstain: 'abstained on the motion',
}

/** A topic's stage, what has happened on it and what was said. */
export const historyQuery = (id: Topic['id']) =>
  queryOptions({
    queryKey: key('history', id),
    queryFn: () =>
      read((db) => {
        const topic = db.topics.find((t) => t.id === id)!
        const name = (by: string) => nameOf(db.people, by)
        const threads = db.threads.filter((t) => t.topic === id)
        const open = openThreads(db, id)
        const happened: Happening[] = [
          ...topic.stages.map((s) => ({
            id: `stage-${s.stage}`,
            at: s.at,
            who: name(s.by),
            act: `moved the topic to ${STAGES[s.stage].label}`,
          })),
          ...db.protocols
            .filter((p) => p.topic === id)
            .map((p) => ({
              id: p.id,
              at: p.at,
              who: name(p.by),
              act: `published protocol version ${p.version}`,
              detail: p.note,
            })),
          ...db.votes
            .filter((v) => v.topic === id)
            .map((v) => ({
              id: `vote-${v.by}`,
              at: v.at,
              who: name(v.by),
              act: SAID[v.choice],
            })),
          ...threads.flatMap((t) => {
            const about = { id: t.id, about: t.about }
            return [
              {
                id: `opened-${t.id}`,
                at: t.comments[0]!.at,
                who: name(t.comments[0]!.by),
                act: 'opened the thread',
                thread: about,
              },
              ...(t.resolved
                ? [
                    {
                      id: `resolved-${t.id}`,
                      at: t.resolved.at,
                      who: name(t.resolved.by),
                      act: 'resolved the thread',
                      thread: about,
                    },
                  ]
                : []),
            ]
          }),
        ]
        return {
          closed: closed(topic),
          open: open.length,
          happened,
          // Open threads first.
          threads: [...open, ...threads.filter((t) => t.resolved)].map(
            (t): Discussion => ({
              id: t.id,
              about: t.about,
              comments: t.comments.map((c) => ({
                id: c.id,
                who: name(c.by),
                at: c.at,
                body: c.body,
              })),
              ...(t.resolved && {
                resolved: { who: name(t.resolved.by), at: t.resolved.at },
              }),
            }),
          ),
        }
      }),
  })
