import { queryOptions } from '@tanstack/react-query'
import type { Evidence, Link, Place, Subject } from '@metacensus/library-ui'
import { citedAnchor, key, paperFile, read } from '../../../server'
import {
  FIELDS,
  STAGES,
  type Choice,
  type Db,
  type Extraction,
  type Field,
  type Paper,
  type Person,
  type ProtocolVersion,
  type Stamp,
  type Topic,
} from '../../../server/model'
import { keptRead, stageOf, tally } from '../../../server/rules'

type PaperFile = NonNullable<Awaited<ReturnType<typeof paperFile>>>

type Standing = {
  /** The reads a claim cites: all of the field's while it has an open
   *  disagreement or none, else only the read its resolution kept. */
  cited: Extraction[]
  /** What the claim says: what was settled, else what was read; where the
   *  extractors differ and none has settled it, both. */
  value: string
  /** The extractors have not settled it. */
  held: boolean
}

type Records = {
  topic: Topic
  people: Person[]
  papers: Paper[]
  extractions: Extraction[]
  standing: (paper: Paper['id'], field: Field) => Standing
  disagreements: Db['disagreements']
  protocol: ProtocolVersion | undefined
  votes: Record<Choice, number>
}

/** The two values read, '1,284 or 1,248'. */
const readsOf = (extractions: Extraction[], d: Db['disagreements'][number]) =>
  d.extractions
    .map((id) => extractions.find((x) => x.id === id)!.value)
    .join(' or ')

const recordsOf = (db: Db, id: Topic['id']): Records | null => {
  const topic = db.topics.find((t) => t.id === id)
  if (!topic) return null
  const papers = db.papers.filter((p) => p.topic === id)
  const own = new Set(papers.map((p) => p.id))
  const versions = db.protocols
    .filter((p) => p.topic === id)
    .sort((a, b) => a.version - b.version)
  const extractions = db.extractions.filter((x) => own.has(x.paper))
  const disagreements = db.disagreements.filter((d) => own.has(d.paper))
  const standing = (paper: Paper['id'], field: Field): Standing => {
    const reads = extractions.filter(
      (x) => x.paper === paper && x.field === field,
    )
    const of = disagreements.filter(
      (d) => d.paper === paper && d.field === field,
    )
    const open = of.find((d) => !d.resolved)
    const last = of.at(-1)
    if (open)
      return { cited: reads, value: readsOf(extractions, open), held: true }
    if (last)
      return {
        cited: [keptRead(db, last)],
        value: last.resolved!.value,
        held: false,
      }
    return { cited: reads, value: reads.at(-1)?.value ?? '', held: false }
  }
  return {
    topic,
    people: db.people,
    papers,
    extractions,
    standing,
    disagreements,
    protocol: versions.at(-1),
    votes: tally(db, id),
  }
}

type Claim = {
  /** Its Subject's id in the evidence. */
  id: string
  text: string
  /** The places it cites; none, where its paper has no copy to point into. */
  cites: number
}

type Dispute = {
  id: string
  paper: Paper['id']
  /** 'Participants in 2026 Example'. */
  name: string
  /** The two values read, '1,284 or 1,248'. */
  reads: string
}

export type Report = {
  topic: Topic
  stage: keyof typeof STAGES
  /** Who made it: the lead, then whoever extracted. */
  authors: Person[]
  /** When it was last settled: when the topic last changed stage. */
  at: string
  published?: Stamp & { name: string }
  votes: Record<Choice, number>
  /** How many values were read: each field of each paper read at least
   *  once. */
  values: number
  protocol?: ProtocolVersion
  findings: { paper: Paper; claims: Claim[] }[]
  /** The disagreements that hold publishing, which the report names. */
  open: Dispute[]
  evidence: Evidence
}

const CLAIMS: Record<
  string,
  [Field[], (cite: string, v: (f: Field) => string) => string]
> = {
  participants: [
    ['participants'],
    (cite, v) => `${cite} enrolled ${v('participants')} participants.`,
  ],
  events: [
    ['events'],
    (cite, v) =>
      `${cite} reports ${v('events')} participants with the outcome.`,
  ],
  effect: [
    ['odds-ratio', 'ci-low', 'ci-high'],
    (cite, v) =>
      `${cite} found an odds ratio of ${v('odds-ratio')} (95% CI ${v('ci-low')} to ${v('ci-high')}).`,
  ],
}

function reportOf(
  {
    topic,
    people,
    papers,
    extractions,
    standing,
    disagreements,
    protocol,
    votes,
  }: Records,
  files: Map<Paper['id'], PaperFile>,
): Report {
  const open = disagreements.filter((d) => !d.resolved)
  const places = new Map<string, Place>()
  const subjects: Subject[] = []
  const links: Link[] = []
  const findings: Report['findings'] = []

  const person = (id: Person['id']) => people.find((p) => p.id === id)!

  for (const paper of papers) {
    const file = files.get(paper.id)
    const claims: Claim[] = []
    for (const [name, [fields, sentence]] of Object.entries(CLAIMS)) {
      const stands = new Map(fields.map((f) => [f, standing(paper.id, f)]))
      const found = [...stands.values()].map(({ cited }) => cited)
      if (found.some((read) => read.length === 0)) continue
      const disputed = [...stands.values()].some(({ held }) => held)
      const id = `${paper.id}:${name}`
      const text =
        sentence(paper.cite, (f) => stands.get(f)!.value) +
        (disputed ? ' The extractors have not settled every value.' : '')
      subjects.push({ id, text })
      const placed = new Set<string>()
      for (const x of found.flat()) {
        const cited = file && citedAnchor(x, file)
        const place: Place | undefined = !file
          ? undefined
          : cited
            ? {
                id: `${paper.id}:${cited.key}`,
                source: file.source.sha256,
                anchor: cited.anchor,
              }
            : x.page
              ? {
                  id: `${paper.id}:page-${x.page}`,
                  source: file.source.sha256,
                  page: x.page,
                }
              : undefined
        if (!place || placed.has(place.id)) continue
        placed.add(place.id)
        places.set(place.id, place)
        links.push({ subject: id, place: place.id, relation: 'reads' })
      }
      claims.push({ id, text, cites: placed.size })
    }
    findings.push({ paper, claims })
  }

  const names = new Set([topic.lead, ...extractions.map((x) => x.by)])
  const last = topic.stages.at(-1)!
  return {
    topic,
    stage: stageOf(topic),
    authors: [...names].map(person),
    at: last.at,
    ...(last.stage === 'published' && {
      published: { ...last, name: person(last.by).name },
    }),
    votes,
    values: new Set(extractions.map((x) => `${x.paper}:${x.field}`)).size,
    protocol,
    findings,
    open: open.map((d) => {
      const paper = papers.find((p) => p.id === d.paper)!
      return {
        id: d.id,
        paper: paper.id,
        name: `${FIELDS[d.field]} in ${paper.cite}`,
        reads: readsOf(extractions, d),
      }
    }),
    evidence: {
      sources: [...files.values()].map((f) => f.source),
      places: [...places.values()],
      subjects,
      links,
    },
  }
}

/** A topic's report, or null where there is no such topic. The papers' files
 *  load with it, which the layouts read them from. */
export const reportQuery = (id: Topic['id']) =>
  queryOptions({
    queryKey: key('report', id),
    queryFn: async () => {
      const records = await read((db) => recordsOf(db, id))
      if (!records) return null
      const got = await Promise.all(records.papers.map(paperFile))
      const files = new Map(
        records.papers.flatMap((p, i) => (got[i] ? [[p.id, got[i]]] : [])),
      )
      return reportOf(records, files)
    },
  })
