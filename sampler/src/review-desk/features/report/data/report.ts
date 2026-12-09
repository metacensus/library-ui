import { queryOptions } from '@tanstack/react-query'
import type { Evidence, Link, Place, Subject } from '@metacensus/library-ui'
import { key, paperFile, read } from '../../../server'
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
import { openDisagreements, stageOf, tally } from '../../../server/rules'

// What the report and its audit say of a topic, derived from its records: a
// claim for each value a paper's extractors read, set against the places they
// read it, and what holds the report from publishing.

/** A paper's file, as the server answers it. */
type PaperFile = NonNullable<Awaited<ReturnType<typeof paperFile>>>

/** The records a report is made of, as the server answers them. */
type Records = {
  topic: Topic
  people: Person[]
  papers: Paper[]
  extractions: Extraction[]
  /** Every disagreement over the topic's papers, settled or not. */
  disagreements: Db['disagreements']
  /** Those still unresolved, which hold publishing. */
  open: Db['disagreements']
  protocol: ProtocolVersion | undefined
  votes: Record<Choice, number>
}

const recordsOf = (db: Db, id: Topic['id']): Records | null => {
  const topic = db.topics.find((t) => t.id === id)
  if (!topic) return null
  const papers = db.papers.filter((p) => p.topic === id)
  const own = new Set(papers.map((p) => p.id))
  const versions = db.protocols
    .filter((p) => p.topic === id)
    .sort((a, b) => a.version - b.version)
  return {
    topic,
    people: db.people,
    papers,
    extractions: db.extractions.filter((x) => own.has(x.paper)),
    disagreements: db.disagreements.filter((d) => own.has(d.paper)),
    open: openDisagreements(db, id),
    protocol: versions.at(-1),
    votes: tally(db, id),
  }
}

export type Claim = {
  /** Its Subject's id in the evidence. */
  id: string
  text: string
  /** Held by a value the extractors have not settled. */
  disputed: boolean
  /** The places it cites; none, where its paper has no copy to point into. */
  cites: number
}

/** What a disagreement holds, in words that name it. */
export type Dispute = {
  id: string
  paper: Paper['id']
  /** 'Participants in Example et al. 2026'. */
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
  protocol?: ProtocolVersion
  findings: { paper: Paper; claims: Claim[] }[]
  /** The disagreements that hold publishing, which the report names. */
  open: Dispute[]
  evidence: Evidence
}

/** What an effect is read from. */
const EFFECT = ['odds-ratio', 'ci-low', 'ci-high'] as const

/** The sentence each field, or the effect's three together, makes. */
const SENTENCES: Record<
  string,
  (cite: string, v: (f: Field) => string) => string
> = {
  participants: (cite, v) =>
    `${cite} enrolled ${v('participants')} participants.`,
  events: (cite, v) =>
    `${cite} reports ${v('events')} participants with the outcome.`,
  effect: (cite, v) =>
    `${cite} found an odds ratio of ${v('odds-ratio')} (95% CI ${v('ci-low')} to ${v('ci-high')}).`,
}

/** The report from the topic's records and each paper's file. */
function reportOf(
  {
    topic,
    people,
    papers,
    extractions,
    disagreements,
    open,
    protocol,
    votes,
  }: Records,
  files: Map<Paper['id'], PaperFile>,
): Report {
  const places = new Map<string, Place>()
  const subjects: Subject[] = []
  const links: Link[] = []
  const findings: Report['findings'] = []

  const person = (id: Person['id']) => people.find((p) => p.id === id)!
  const reads = (paper: Paper, field: Field) =>
    extractions.filter((x) => x.paper === paper.id && x.field === field)

  for (const paper of papers) {
    const file = files.get(paper.id)
    const heldHere = (field: Field) =>
      open.find((d) => d.paper === paper.id && d.field === field)
    /** A field's value: what was settled, else what was read; where the
     *  extractors differ and none has settled it, both. */
    const value = (field: Field) => {
      const held = heldHere(field)
      if (held) {
        return held.extractions
          .map((id) => extractions.find((x) => x.id === id)!.value)
          .join(' or ')
      }
      const settled = disagreements
        .filter((d) => d.paper === paper.id && d.field === field && d.resolved)
        .at(-1)
      return settled?.resolved!.value ?? reads(paper, field).at(-1)?.value ?? ''
    }
    const claims: Claim[] = []
    const groups: [string, Field[]][] = [
      ['participants', ['participants']],
      ['events', ['events']],
      ['effect', [...EFFECT]],
    ]
    for (const [name, fields] of groups) {
      const read = fields.flatMap((f) => reads(paper, f))
      if (fields.some((f) => reads(paper, f).length === 0)) continue
      const disputed = fields.some(heldHere)
      const id = `${paper.id}:${name}`
      const text =
        SENTENCES[name]!(paper.cite, value) +
        (disputed ? ' The extractors have not settled every value.' : '')
      subjects.push({ id, text })
      const cited = new Set<string>()
      for (const x of read) {
        const anchor = x.anchor && file?.anchors[x.anchor]
        const place: Place | undefined = !file
          ? undefined
          : anchor
            ? {
                id: `${paper.id}:${x.anchor}`,
                source: file.source.sha256,
                anchor,
              }
            : x.page
              ? {
                  id: `${paper.id}:page-${x.page}`,
                  source: file.source.sha256,
                  page: x.page,
                }
              : undefined
        if (!place || cited.has(place.id)) continue
        cited.add(place.id)
        places.set(place.id, place)
        links.push({ subject: id, place: place.id, relation: 'reads' })
      }
      claims.push({ id, text, disputed, cites: cited.size })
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
    protocol,
    findings,
    open: open.map((d) => {
      const paper = papers.find((p) => p.id === d.paper)!
      return {
        id: d.id,
        paper: paper.id,
        name: `${FIELDS[d.field]} in ${paper.cite}`,
        reads: d.extractions
          .map((id) => extractions.find((x) => x.id === id)!.value)
          .join(' or '),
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
      const files = new Map<Paper['id'], PaperFile>()
      await Promise.all(
        records.papers.map(async (paper) => {
          const file = await paperFile(paper)
          if (file) files.set(paper.id, file)
        }),
      )
      return reportOf(records, files)
    },
  })
