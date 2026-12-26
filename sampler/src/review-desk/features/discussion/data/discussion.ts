import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import {
  STAGES,
  type Choice,
  type Db,
  type Thread,
  type Topic,
} from '../../../server/model'
import { nameOf } from '../../../server/people'
import { closed, openThreads } from '../../../server/rules'

/** One thing that happened on a topic, and who did it. */
export type Happening = {
  id: string
  at: string
  who: string
  act: string
  /** The thread it is about, which it links to. */
  thread?: Pick<Thread, 'id' | 'about'>
  detail?: string
}

/** A thread with its people named. */
export type Discussion = {
  id: Thread['id']
  about: string
  comments: { id: string; who: string; at: string; body: string }[]
  resolved?: { who: string; at: string }
}

/** What a new thread may be about: one of the topic's papers, or its
 *  current protocol version. */
export type Subject = {
  value: string
  label: string
  subject: NonNullable<Thread['subject']>
}

const SAID: Record<Choice, string> = {
  for: 'voted for the motion',
  against: 'voted against the motion',
  abstain: 'abstained on the motion',
}

/** Everything that happened on a topic: its stages, protocol versions,
 *  votes, and the threads opened and resolved. */
export function happenedOn(db: Db, id: Topic['id']): Happening[] {
  const topic = db.topics.find((t) => t.id === id)!
  const name = (by: string) => nameOf(db.people, by)
  return [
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
    ...db.threads
      .filter((t) => t.topic === id)
      .flatMap((t) => {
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
}

/** A topic's threads, the open ones newest first, then the resolved; what
 *  has happened on it; and what a new thread may be about. */
export const discussionQuery = (id: Topic['id']) =>
  queryOptions({
    queryKey: key('discussion', id),
    queryFn: () =>
      read((db) => {
        const topic = db.topics.find((t) => t.id === id)!
        const name = (by: string) => nameOf(db.people, by)
        const open = openThreads(db, id).reverse()
        const resolved = db.threads.filter((t) => t.topic === id && t.resolved)
        const version = db.protocols
          .filter((p) => p.topic === id)
          .reduce((a, b) => (a.version > b.version ? a : b))
        const subjects: Subject[] = [
          ...db.papers
            .filter((p) => p.topic === id)
            .map((p): Subject => ({
              value: p.id,
              label: p.cite,
              subject: { kind: 'paper', id: p.id },
            })),
          {
            value: version.id,
            label: `Protocol version ${version.version}`,
            subject: { kind: 'protocol', id: version.id },
          },
        ]
        return {
          closed: closed(topic),
          openCount: open.length,
          happened: happenedOn(db, id),
          subjects,
          threads: [...open, ...resolved].map((t): Discussion => ({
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
          })),
        }
      }),
  })
