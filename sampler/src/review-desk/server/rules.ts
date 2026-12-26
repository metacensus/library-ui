import type {
  Choice,
  Comment,
  Db,
  Disagreement,
  Extraction,
  Notify,
  Paper,
  Person,
  ProtocolVersion,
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

function find<R extends { id: string }>(records: R[], id: string) {
  const record = records.find((r) => r.id === id)
  if (!record) throw new Error(`No record has the id ${id}`)
  return record
}

const replaced = <R extends { id: string }>(
  records: R[],
  id: string,
  to: (record: R) => R,
) => {
  const record = find(records, id)
  return records.map((r) => (r === record ? to(r) : r))
}

export const stageOf = (topic: Topic): Stage => topic.stages.at(-1)!.stage

export const closed = (topic: Topic) => {
  const stage = stageOf(topic)
  return stage === 'signed-off' || stage === 'published'
}

function inStage(db: Db, id: Topic['id'], stage: Stage) {
  const now = stageOf(find(db.topics, id))
  if (now !== stage) throw new Held(`The topic is ${now}, not ${stage}.`)
}

/** The stage after each that nothing holds. */
const NEXT = { scoping: 'extracting', extracting: 'voting' } as const

const moved = (db: Db, id: Topic['id'], stage: Stage, stamp: Stamp): Db => ({
  ...db,
  topics: replaced(db.topics, id, (t) => ({
    ...t,
    stages: [...t.stages, { ...stamp, stage }],
  })),
})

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

export const openThreads = (db: Db, topic: Topic['id']) =>
  db.threads.filter((t) => t.topic === topic && !t.resolved)

export function openDisagreements(db: Db, topic: Topic['id']) {
  const papers = new Set(
    db.papers.filter((p) => p.topic === topic).map((p) => p.id),
  )
  return db.disagreements.filter((d) => papers.has(d.paper) && !d.resolved)
}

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

const TOPIC_OF: Record<
  NonNullable<Thread['subject']>['kind'],
  (db: Db, id: string) => Topic['id'] | undefined
> = {
  paper: (db, id) => db.papers.find((p) => p.id === id)?.topic,
  extraction: (db, id) => {
    const paper = db.extractions.find((x) => x.id === id)?.paper
    return db.papers.find((p) => p.id === paper)?.topic
  },
  protocol: (db, id) => db.protocols.find((p) => p.id === id)?.topic,
}

/** Opens a thread on a topic with its first comment; its subject, where it
 *  has one, is a record of that topic, and one that is not, or is none, is
 *  held. */
export function openThread(
  db: Db,
  opened: Stamp &
    Pick<Thread, 'topic' | 'about' | 'subject'> &
    Pick<Comment, 'body'>,
): Db {
  const { topic, about, subject, body, ...stamp } = opened
  find(db.people, stamp.by)
  find(db.topics, topic)
  if (subject && TOPIC_OF[subject.kind](db, subject.id) !== topic) {
    throw new Held('The subject is not on the topic.')
  }
  const n = db.threads.filter((t) => t.topic === topic).length
  const thread: Thread = {
    id: `${topic}-th-${n + 1}`,
    topic,
    about,
    ...(subject && { subject }),
    comments: [{ ...stamp, id: '1', body }],
  }
  return { ...db, threads: [...db.threads, thread] }
}

export function resolveThread(db: Db, id: Thread['id'], stamp: Stamp): Db {
  find(db.people, stamp.by)
  if (find(db.threads, id).resolved) throw new Held('The thread is resolved.')
  return {
    ...db,
    threads: replaced(db.threads, id, (t) => ({ ...t, resolved: stamp })),
  }
}

/** A value as a reading of it, so '1,284' and '1284 ' are one value. A comma
 *  is a thousands separator, so '1,5' reads as 15; inner whitespace stays. */
const normal = (value: string) => {
  const plain = value.trim().replace(/,/g, '')
  return plain !== '' && Number.isFinite(Number(plain))
    ? String(Number(plain))
    : plain.toLowerCase()
}

/** The read a resolution kept: the one whose value it settled on, or the
 *  first where it kept neither. */
export function keptRead(db: Db, disagreement: Disagreement): Extraction {
  const reads = disagreement.extractions.map((id) => find(db.extractions, id))
  const { value } = disagreement.resolved!
  return reads.find((x) => normal(x.value) === normal(value)) ?? reads[0]!
}

/** Records a value read from a paper of a topic in extracting, at a page its
 *  file has. A read that differs makes a Disagreement, unless one on the field
 *  is open: once one is resolved, from the value it settled on; before, from
 *  another person's latest read. */
export function extract(db: Db, read: Omit<Extraction, 'id'>): Db {
  find(db.people, read.by)
  const paper = find(db.papers, read.paper)
  inStage(db, paper.topic, 'extracting')
  if (
    read.page !== undefined &&
    paper.pages !== undefined &&
    (read.page < 1 || read.page > paper.pages)
  ) {
    throw new Held(`The paper has pages 1 to ${paper.pages}.`)
  }
  const added: Extraction = { ...read, id: `x-${db.extractions.length + 1}` }
  const recorded = { ...db, extractions: [...db.extractions, added] }
  const same = (x: Pick<Extraction, 'paper' | 'field'>) =>
    x.paper === read.paper && x.field === read.field
  const on = db.disagreements.filter(same)
  if (on.some((d) => !d.resolved)) return recorded
  const settled = on.filter((d) => d.resolved).at(-1)
  let against: Extraction | undefined
  if (settled) {
    if (normal(read.value) !== normal(settled.resolved!.value)) {
      against = keptRead(db, settled)
    }
  } else {
    const latest = new Map<Person['id'], Extraction>()
    for (const x of db.extractions.filter(same)) latest.set(x.by, x)
    latest.delete(read.by)
    against = [...latest.values()].find(
      (x) => normal(x.value) !== normal(read.value),
    )
  }
  if (!against) return recorded
  return {
    ...recorded,
    disagreements: [
      ...db.disagreements,
      {
        id: `d-${db.disagreements.length + 1}`,
        paper: read.paper,
        field: read.field,
        extractions: [against.id, added.id],
      },
    ],
  }
}

/** Settles an open disagreement on a value, recording who did. */
export function resolveDisagreement(
  db: Db,
  id: Disagreement['id'],
  resolved: Stamp & { value: string },
): Db {
  find(db.people, resolved.by)
  if (find(db.disagreements, id).resolved) {
    throw new Held('The disagreement is resolved.')
  }
  return {
    ...db,
    disagreements: replaced(db.disagreements, id, (d) => ({ ...d, resolved })),
  }
}

/** Signs off a topic in voting once none of its threads is open. */
export function signOff(db: Db, id: Topic['id'], stamp: Stamp): Db {
  find(db.people, stamp.by)
  inStage(db, id, 'voting')
  const open = openThreads(db, id)
  if (open.length) throw new Held('A thread is still open.', open)
  return moved(db, id, 'signed-off', stamp)
}

/** Publishes a signed-off topic once none of its disagreements is open. */
export function publish(db: Db, id: Topic['id'], stamp: Stamp): Db {
  find(db.people, stamp.by)
  inStage(db, id, 'signed-off')
  const open = openDisagreements(db, id)
  if (open.length) throw new Held('A disagreement is unresolved.', open)
  return moved(db, id, 'published', stamp)
}

/** Moves a topic on from the stage `from`, which the caller saw it in; a
 *  topic that has since moved is held, so a repeated call skips nothing. */
export function advance(
  db: Db,
  id: Topic['id'],
  stamp: Stamp,
  from: Stage,
): Db {
  find(db.people, stamp.by)
  inStage(db, id, from)
  if (from === 'published') throw new Held('The topic is published.')
  if (from === 'voting') return signOff(db, id, stamp)
  if (from === 'signed-off') return publish(db, id, stamp)
  return moved(db, id, NEXT[from], stamp)
}

/** Publishes the next version of a topic's protocol, until it is signed off. */
export function reviseProtocol(
  db: Db,
  revised: Omit<ProtocolVersion, 'id' | 'version'>,
): Db {
  find(db.people, revised.by)
  const topic = find(db.topics, revised.topic)
  if (closed(topic)) {
    throw new Held(`The topic is ${stageOf(topic)}, so its protocol is closed.`)
  }
  if (revised.fields.length === 0) {
    throw new Held('A protocol reads at least one field from each paper.')
  }
  const version =
    Math.max(
      0,
      ...db.protocols
        .filter((p) => p.topic === revised.topic)
        .map((p) => p.version),
    ) + 1
  return {
    ...db,
    protocols: [
      ...db.protocols,
      { ...revised, id: `${revised.topic}-v${version}`, version },
    ],
  }
}

/** Adds a person, unless their email already names one. Their `topics` join
 *  their work, each once, and only those the desk holds. */
export function invite(db: Db, person: Omit<Person, 'id'>): Db {
  if (db.people.some((p) => p.email === person.email)) {
    throw new Held(`${person.email} is already invited.`)
  }
  return {
    ...db,
    people: [
      ...db.people,
      {
        ...person,
        id: `pe-${db.people.length + 1}`,
        topics: [...new Set(person.topics)].filter((id) =>
          db.topics.some((t) => t.id === id),
        ),
      },
    ],
  }
}

export const setNotify = (db: Db, notify: Notify[]): Db => ({
  ...db,
  notify: [...new Set(notify)],
})

const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** What a topic waits on next, and from whom. `mine` steps wait on the person
 *  asked about; the rest say what holds the topic, or that nothing does. */
export type Step = {
  topic: Topic['id']
  kind: 'settle' | 'resolve' | 'vote' | 'extract' | 'advance' | 'held' | 'done'
  /** The step by its verb: "Settle 1 disagreement", "Open voting". */
  label: string
  /** What the topic is held by: "Held by 1 thread", "Held by your vote". */
  held: string
  mine: boolean
  /** The record the step is taken on, where it is one. */
  at?: { paper: Paper['id'] } | { thread: Thread['id'] }
}

/** The person's steps first, by what holds others most: a disagreement
 *  holds every reader of the report, a thread holds sign-off, and a lead's
 *  go-ahead holds no one else. */
const KINDS: Step['kind'][] = [
  'settle',
  'resolve',
  'vote',
  'extract',
  'advance',
  'held',
  'done',
]

/** What moves each stage on, and what its lead does to move it. */
const MOVES = {
  scoping: 'Start extracting',
  extracting: 'Open voting',
  voting: 'Sign off',
  'signed-off': 'Review and publish',
} as const

/** What the topic's current protocol reads from each paper. */
export const protocolFields = (db: Db, topic: Topic['id']) =>
  db.protocols
    .filter((p) => p.topic === topic)
    .reduce<ProtocolVersion | undefined>(
      (latest, p) => (latest && latest.version > p.version ? latest : p),
      undefined,
    )?.fields ?? []

/** Who may vote on a topic, in the people's order: its lead, the extractors
 *  on its papers, anyone whose `topics` names it, and anyone who has voted
 *  on it, since `vote` takes anyone's. */
export function eligibleVoters(db: Db, topic: Topic['id']): Person[] {
  const { lead } = find(db.topics, topic)
  const papers = new Set(
    db.papers.filter((p) => p.topic === topic).map((p) => p.id),
  )
  const named = new Set([
    lead,
    ...db.extractions.filter((x) => papers.has(x.paper)).map((x) => x.by),
    ...db.votes.filter((v) => v.topic === topic).map((v) => v.by),
  ])
  return db.people.filter((p) => named.has(p.id) || p.topics?.includes(topic))
}

/** The current protocol's fields read from a paper, by anyone, or by `by`
 *  where given, in the protocol's order. */
export function fieldsRead(db: Db, paper: Paper['id'], by?: Person['id']) {
  const fields = protocolFields(db, find(db.papers, paper).topic)
  return fields.filter((field) =>
    db.extractions.some(
      (x) =>
        x.paper === paper &&
        x.field === field &&
        (by === undefined || x.by === by),
    ),
  )
}

/** The paper after `paper` in its topic, wrapping round, with a file to read
 *  and a field of the current protocol `me` has not read; none when every
 *  other is read. */
export function nextPaper(
  db: Db,
  paper: Paper['id'],
  me: Person['id'],
): Paper | undefined {
  const { topic } = find(db.papers, paper)
  const papers = db.papers.filter((p) => p.topic === topic)
  const at = papers.findIndex((p) => p.id === paper)
  const fields = protocolFields(db, topic).length
  return [...papers.slice(at + 1), ...papers.slice(0, at)].find(
    (p) => p.file !== undefined && fieldsRead(db, p.id, me).length < fields,
  )
}

/** Every step on `topic` that waits on `me`, most holding first. */
function stepsOn(db: Db, topic: Topic, me: Person['id']): Step[] {
  const stage = stageOf(topic)
  const leads = topic.lead === me
  const steps: Step[] = []
  const papers = db.papers.filter((p) => p.topic === topic.id)

  const disagreements = openDisagreements(db, topic.id)
  if (leads && disagreements.length) {
    const n = disagreements.length
    steps.push({
      topic: topic.id,
      kind: 'settle',
      label: `Settle ${counted(n, 'disagreement')}`,
      held: `Held by ${counted(n, 'disagreement')}`,
      mine: true,
      at: { paper: disagreements[0]!.paper },
    })
  }
  const threads = openThreads(db, topic.id).filter(
    (t) => leads || t.comments.some((c) => c.by === me),
  )
  if (threads.length) {
    const n = threads.length
    steps.push({
      topic: topic.id,
      kind: 'resolve',
      label: `Resolve ${counted(n, 'thread')}`,
      held: `Held by ${counted(n, 'open thread')}`,
      mine: true,
      at: { thread: threads[0]!.id },
    })
  }
  if (
    stage === 'voting' &&
    !db.votes.some((v) => v.topic === topic.id && v.by === me)
  ) {
    steps.push({
      topic: topic.id,
      kind: 'vote',
      label: 'Vote on the motion',
      held: 'Held by your vote',
      mine: true,
    })
  }
  const person = db.people.find((p) => p.id === me)
  const extracts =
    !leads &&
    (person?.topics?.includes(topic.id) ||
      db.extractions.some(
        (x) => x.by === me && papers.some((p) => p.id === x.paper),
      ))
  if (stage === 'extracting' && extracts) {
    const fields = protocolFields(db, topic.id)
    const unread = papers.filter((paper) =>
      fields.some(
        (field) =>
          !db.extractions.some(
            (x) => x.paper === paper.id && x.field === field && x.by === me,
          ),
      ),
    )
    if (unread.length) {
      steps.push({
        topic: topic.id,
        kind: 'extract',
        label: `Extract from ${counted(unread.length, 'paper')}`,
        held: 'Held by your reads',
        mine: true,
        at: { paper: unread[0]!.id },
      })
    }
  }
  const move = advanceOf(db, topic)
  if (leads && move.kind === 'advance') {
    steps.push({ ...move, held: 'Held by you, its lead', mine: true })
  }
  return steps
}

/** What moves a topic on, whoever takes it: its lead's go-ahead, or what holds
 *  it, or nothing once it is published. */
function advanceOf(db: Db, topic: Topic): Step {
  const stage = stageOf(topic)
  if (stage === 'published') {
    return {
      topic: topic.id,
      kind: 'done',
      label: 'Published',
      held: 'Held by nothing',
      mine: false,
    }
  }
  const n =
    stage === 'voting'
      ? openThreads(db, topic.id).length
      : stage === 'signed-off'
        ? openDisagreements(db, topic.id).length
        : 0
  if (n) {
    const by = `Held by ${counted(n, stage === 'voting' ? 'thread' : 'disagreement')}`
    return { topic: topic.id, kind: 'held', label: by, held: by, mine: false }
  }
  const lead = db.people.find((p) => p.id === topic.lead)
  return {
    topic: topic.id,
    kind: 'advance',
    label: MOVES[stage],
    held: `Held by ${lead?.name ?? 'its lead'}`,
    mine: false,
  }
}

/** A topic's next step as `me` sees it: their own first step on it, else
 *  what moves it on. */
export const nextStep = (db: Db, topic: Topic, me: Person['id']): Step =>
  stepsOn(db, topic, me)[0] ?? advanceOf(db, topic)

/** Every step across the topics that waits on `me`, those holding others
 *  most first, then in the topics' order. */
export const nextSteps = (db: Db, me: Person['id']): Step[] =>
  db.topics
    .flatMap((topic) => stepsOn(db, topic, me))
    .sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind))
