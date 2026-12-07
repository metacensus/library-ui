import type {
  Choice,
  Db,
  Disagreement,
  Stage,
  Stamp,
  Thread,
  Topic,
  Vote,
} from './model'

// What an action does to the rest of the records. Each change returns a new
// Db, and one the records do not allow throws a Held naming what holds it.

export class Held extends Error {
  name = 'Held'
  /** The threads or disagreements to settle first. */
  by: (Thread | Disagreement)[]
  constructor(message: string, by: (Thread | Disagreement)[] = []) {
    super(message)
    this.by = by
  }
}

export const stageOf = (topic: Topic): Stage => topic.stages.at(-1)!.stage

const topicIn = (db: Db, id: Topic['id']) => {
  const topic = db.topics.find((t) => t.id === id)
  if (!topic) throw new Error(`No topic ${id}`)
  return topic
}

const moved = (db: Db, topic: Topic, stage: Stage, stamp: Stamp): Db => ({
  ...db,
  topics: db.topics.map((t) =>
    t === topic ? { ...t, stages: [...t.stages, { ...stamp, stage }] } : t,
  ),
})

/** Each choice's count of the topic's votes. */
export function tally(db: Db, topic: Topic['id']): Record<Choice, number> {
  const counts = { for: 0, against: 0, abstain: 0 }
  for (const vote of db.votes) if (vote.topic === topic) counts[vote.choice]++
  return counts
}

/** Casts a vote, replacing the person's earlier one on the topic. */
export function vote(db: Db, cast: Vote): Db {
  const stage = stageOf(topicIn(db, cast.topic))
  if (stage !== 'voting') throw new Held(`The topic is ${stage}, not voting.`)
  return {
    ...db,
    votes: [
      ...db.votes.filter((v) => !(v.topic === cast.topic && v.by === cast.by)),
      cast,
    ],
  }
}

/** The topic's open threads, which hold its sign-off. */
export const openThreads = (db: Db, topic: Topic['id']) =>
  db.threads.filter((t) => t.topic === topic && !t.resolved)

/** The unresolved disagreements over the topic's papers, which hold its
 *  publishing. */
export function openDisagreements(db: Db, topic: Topic['id']) {
  const papers = new Set(
    db.papers.filter((p) => p.topic === topic).map((p) => p.id),
  )
  return db.disagreements.filter((d) => papers.has(d.paper) && !d.resolved)
}

export function resolveThread(db: Db, id: Thread['id'], stamp: Stamp): Db {
  return {
    ...db,
    threads: db.threads.map((t) =>
      t.id === id ? { ...t, resolved: stamp } : t,
    ),
  }
}

export function resolveDisagreement(
  db: Db,
  id: Disagreement['id'],
  resolved: Stamp & { value: string },
): Db {
  return {
    ...db,
    disagreements: db.disagreements.map((d) =>
      d.id === id ? { ...d, resolved } : d,
    ),
  }
}

/** Signs off a topic in voting once none of its threads is open. */
export function signOff(db: Db, id: Topic['id'], stamp: Stamp): Db {
  const topic = topicIn(db, id)
  const stage = stageOf(topic)
  if (stage !== 'voting') throw new Held(`The topic is ${stage}, not voting.`)
  const open = openThreads(db, id)
  if (open.length) throw new Held('A thread is still open.', open)
  return moved(db, topic, 'signed-off', stamp)
}

/** Publishes a signed-off topic once none of its disagreements is open. */
export function publish(db: Db, id: Topic['id'], stamp: Stamp): Db {
  const topic = topicIn(db, id)
  const stage = stageOf(topic)
  if (stage !== 'signed-off') {
    throw new Held(`The topic is ${stage}, not signed off.`)
  }
  const open = openDisagreements(db, id)
  if (open.length) throw new Held('A disagreement is unresolved.', open)
  return moved(db, topic, 'published', stamp)
}
