import type {
  Choice,
  Comment,
  Db,
  Disagreement,
  Extraction,
  Notify,
  Person,
  Stage,
  Stamp,
  Thread,
  Topic,
  Vote,
} from './model'

// What an action does to the rest of the records. Each change returns a new
// Db; an id that names nothing throws an Error, and a change the records do
// not allow throws a Held naming what holds it.

export class Held extends Error {
  name = 'Held'
  /** The threads or disagreements to settle first. */
  by: (Thread | Disagreement)[]
  constructor(message: string, by: (Thread | Disagreement)[] = []) {
    super(message)
    this.by = by
  }
}

/** The record with the id, which must name one. */
function find<R extends { id: string }>(records: R[], id: string) {
  const record = records.find((r) => r.id === id)
  if (!record) throw new Error(`No record has the id ${id}`)
  return record
}

/** The records, with the one the id names replaced by what `to` makes it. */
const replaced = <R extends { id: string }>(
  records: R[],
  id: string,
  to: (record: R) => R,
) => {
  const record = find(records, id)
  return records.map((r) => (r === record ? to(r) : r))
}

export const stageOf = (topic: Topic): Stage => topic.stages.at(-1)!.stage

/** Throws unless the topic is in the stage. */
function inStage(db: Db, id: Topic['id'], stage: Stage) {
  const now = stageOf(find(db.topics, id))
  if (now !== stage) throw new Held(`The topic is ${now}, not ${stage}.`)
}

const moved = (db: Db, id: Topic['id'], stage: Stage, stamp: Stamp): Db => ({
  ...db,
  topics: replaced(db.topics, id, (t) => ({
    ...t,
    stages: [...t.stages, { ...stamp, stage }],
  })),
})

/** Each choice's count of the topic's votes. */
export function tally(db: Db, topic: Topic['id']): Record<Choice, number> {
  const counts = { for: 0, against: 0, abstain: 0 }
  for (const vote of db.votes) if (vote.topic === topic) counts[vote.choice]++
  return counts
}

/** Casts a vote on a topic in voting, replacing the person's earlier one. */
export function vote(db: Db, cast: Vote): Db {
  find(db.people, cast.by)
  inStage(db, cast.topic, 'voting')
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

/** Adds a comment to an open thread. */
export function comment(
  db: Db,
  thread: Thread['id'],
  said: Stamp & Pick<Comment, 'body'>,
): Db {
  find(db.people, said.by)
  if (find(db.threads, thread).resolved) {
    throw new Held('The thread is resolved.')
  }
  return {
    ...db,
    threads: replaced(db.threads, thread, (t) => ({
      ...t,
      comments: [...t.comments, { ...said, id: String(t.comments.length + 1) }],
    })),
  }
}

export const resolveThread = (db: Db, id: Thread['id'], stamp: Stamp): Db => ({
  ...db,
  threads: replaced(db.threads, id, (t) => ({ ...t, resolved: stamp })),
})

/** Records a value read from a paper. Where another person's latest read of
 *  the field differs, the two make a Disagreement, unless one is open. */
export function extract(db: Db, read: Omit<Extraction, 'id'>): Db {
  find(db.people, read.by)
  find(db.papers, read.paper)
  const added: Extraction = { ...read, id: `x-${db.extractions.length + 1}` }
  const same = (x: Pick<Extraction, 'paper' | 'field'>) =>
    x.paper === read.paper && x.field === read.field
  const latest = new Map<Person['id'], Extraction>()
  for (const x of db.extractions.filter(same)) latest.set(x.by, x)
  latest.delete(read.by)
  const differs = [...latest.values()].find((x) => x.value !== read.value)
  const open = db.disagreements.some((d) => same(d) && !d.resolved)
  if (!differs || open) {
    return { ...db, extractions: [...db.extractions, added] }
  }
  return {
    ...db,
    extractions: [...db.extractions, added],
    disagreements: [
      ...db.disagreements,
      {
        id: `d-${db.disagreements.length + 1}`,
        paper: read.paper,
        field: read.field,
        extractions: [differs.id, added.id],
      },
    ],
  }
}

export const resolveDisagreement = (
  db: Db,
  id: Disagreement['id'],
  resolved: Stamp & { value: string },
): Db => ({
  ...db,
  disagreements: replaced(db.disagreements, id, (d) => ({ ...d, resolved })),
})

/** Signs off a topic in voting once none of its threads is open. */
export function signOff(db: Db, id: Topic['id'], stamp: Stamp): Db {
  inStage(db, id, 'voting')
  const open = openThreads(db, id)
  if (open.length) throw new Held('A thread is still open.', open)
  return moved(db, id, 'signed-off', stamp)
}

/** Publishes a signed-off topic once none of its disagreements is open. */
export function publish(db: Db, id: Topic['id'], stamp: Stamp): Db {
  inStage(db, id, 'signed-off')
  const open = openDisagreements(db, id)
  if (open.length) throw new Held('A disagreement is unresolved.', open)
  return moved(db, id, 'published', stamp)
}

/** Adds a person, unless their email already names one. */
export function invite(db: Db, person: Omit<Person, 'id'>): Db {
  if (db.people.some((p) => p.email === person.email)) {
    throw new Held(`${person.email} is already invited.`)
  }
  return {
    ...db,
    people: [...db.people, { ...person, id: `pe-${db.people.length + 1}` }],
  }
}

/** Sets what you are told about. */
export const setNotify = (db: Db, notify: Notify[]): Db => ({
  ...db,
  notify: [...new Set(notify)],
})
