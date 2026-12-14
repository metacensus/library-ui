import type {
  Choice,
  Db,
  Extraction,
  Field,
  Paper,
  Person,
  ProtocolVersion,
  Stage,
  Thread,
  Topic,
} from './model'

// Review desk's records, generated from a seeded word list: every name and
// number is invented. The first topic's first paper is the sampler's evidence
// paper, so its values carry the anchors written beside that file.

const GIVEN = ['Ada', 'Bram', 'Cleo', 'Dev', 'Esme', 'Farid', 'Greta', 'Hugo']
const FAMILY = ['Example', 'Sample', 'Placeholder', 'Specimen', 'Fixture']
export const ROLES: Person['role'][] = [
  'Lead reviewer',
  'Extractor',
  'Extractor',
  'Methodologist',
  'Statistician',
]
const FLAVORS = ['quantitative', 'engineering', 'both'] as const
const INTERVENTIONS = [
  'Early mobilisation',
  'Text-message reminders',
  'Community health workers',
  'School breakfasts',
  'Cash transfers',
  'Home visits',
  'Telehealth follow-up',
  'Treated bed nets',
  'Household water filters',
  'Peer support',
  'Pharmacist review',
  'Walking groups',
  'Rent subsidies',
]
const OUTCOMES = [
  'hospital readmission',
  'screening uptake',
  'school attendance',
  'child growth',
  'blood pressure',
  'falls',
  'malaria incidence',
  'diarrhoeal illness',
  'medication errors',
  'depressive symptoms',
  'housing stability',
]
const DESIGNS = [
  'A randomised trial',
  'A cohort study',
  'A cluster trial',
  'A before-and-after study',
]
const SETTINGS = [
  'in rural clinics',
  'in two cities',
  'across four regions',
  'in primary care',
]
const EVIDENCE = '/evidence/evidence-paper.pdf'
const EVIDENCE_PAGES = 2
/** The sampler's generated papers, by how many pages each has. */
const FILES: Record<string, number> = {
  '/papers/two-column.pdf': 3,
  '/papers/single-column.pdf': 3,
  '/papers/scan-text.pdf': 2,
}
const ORDER: Stage[] = [
  'scoping',
  'extracting',
  'voting',
  'signed-off',
  'published',
]
const CRITERIA = [
  'Adults or children in any setting',
  'A comparison group',
  'At least 50 participants',
  'Published since 2000',
  'Reports the outcome at six months or later',
]
const FIELD_KEYS: Field[] = [
  'participants',
  'events',
  'odds-ratio',
  'ci-low',
  'ci-high',
]
const CHOICES: Choice[] = ['for', 'for', 'against', 'for', 'abstain', 'for']

let seed = 7
const next = (n: number) => {
  seed = (seed * 16807) % 2147483647
  return seed % n
}
const pick = <T>(list: readonly T[]) => list[next(list.length)]!
const count = (n: number) => n.toLocaleString('en')
const day = (n: number) => new Date(Date.UTC(2026, 8, 1 + n, 9)).toISOString()

/** The value with its last two characters swapped, as a tired eye reads it. */
const misread = (value: string) =>
  value.slice(0, -2) + value.at(-1) + value.at(-2)

/** Every record, the same on every call. The first topic is voting, held by
 *  an open thread and a disagreement; the rest cycle through the stages, a
 *  signed-off one held only by its disagreements. */
export function generate(): Db {
  seed = 7
  const people: Person[] = GIVEN.map((given, i) => {
    const role = ROLES[i % ROLES.length]!
    return {
      id: `pe-${i + 1}`,
      name: `${given} ${FAMILY[i % FAMILY.length]}`,
      role,
      flavor: pick(FLAVORS),
      email: `${given.toLowerCase()}@example.org`,
      bio: `An invented ${role.toLowerCase()}, like everyone here.`,
    }
  })
  const leads = people.filter((p) => p.role === 'Lead reviewer')
  const [a, b] = people.filter((p) => p.role === 'Extractor') as [
    Person,
    Person,
  ]
  const db: Db = {
    me: people[0]!.id,
    notify: ['threads', 'disagreements'],
    people,
    topics: [],
    papers: [],
    extractions: [],
    disagreements: [],
    votes: [],
    threads: [],
    protocols: [],
  }

  const subjects: [string, string][] = [
    ['Genotype-guided dosing', 'severe toxicity'],
    ...INTERVENTIONS.map((i): [string, string] => [i, pick(OUTCOMES)]),
  ]
  subjects.forEach(([intervention, outcome], t) => {
    const reached = t === 0 ? 2 : t % ORDER.length
    const start = t * 3
    const lead = pick(leads).id
    const topic: Topic = {
      id: `t-${t + 1}`,
      title: `${intervention} and ${outcome}`,
      question: `Does ${intervention.toLowerCase()} change ${outcome}?`,
      motion: `Recommend ${intervention.toLowerCase()}.`,
      lead,
      stages: ORDER.slice(0, reached + 1).map((stage, i) => ({
        stage,
        by: lead,
        at: day(start + i * 9),
      })),
    }
    db.topics.push(topic)
    db.protocols.push(...protocolsOf(topic, start))

    const files = Object.keys(FILES)
    const papers = Array.from({ length: t === 0 ? 4 : 3 + next(2) }, (_, i) => {
      const year = 2008 + next(18)
      const paper: Paper = {
        id: `pa-${db.papers.length + 1}`,
        topic: topic.id,
        title: `${pick(DESIGNS)} of ${intervention.toLowerCase()} ${pick(SETTINGS)}`,
        cite: `${pick(FAMILY)} et al. ${year}`,
        year,
      }
      if (i < 3) {
        paper.file = files[(t + i) % files.length]
        paper.pages = FILES[paper.file!]
      }
      db.papers.push(paper)
      return paper
    })
    if (t === 0) {
      Object.assign(papers[0]!, {
        title:
          'Genotype-guided fluoropyrimidine dosing and severe toxicity in DPYD variant carriers: a retrospective cohort',
        cite: 'Example et al. 2026',
        year: 2026,
        file: EVIDENCE,
        pages: EVIDENCE_PAGES,
      })
    }
    if (reached < 1) return

    for (const [i, paper] of papers.entries()) {
      for (const [field, value, where] of valuesOf(paper)) {
        const at = day(start + 10)
        const first: Extraction = {
          id: `x-${db.extractions.length + 1}`,
          paper: paper.id,
          field,
          value,
          by: a.id,
          at,
          ...where,
        }
        // The second extractor misreads the participants in the first paper.
        const second: Extraction = {
          ...first,
          id: `x-${db.extractions.length + 2}`,
          value: i === 0 && field === 'participants' ? misread(value) : value,
          by: b.id,
        }
        db.extractions.push(first, second)
        if (first.value === second.value) continue
        db.disagreements.push({
          id: `d-${db.disagreements.length + 1}`,
          paper: paper.id,
          field,
          extractions: [first.id, second.id],
          ...(reached === 4 && {
            resolved: { by: lead, at: day(start + 30), value },
          }),
        })
      }
    }

    db.threads.push(...threadsOf(topic, papers[0]!, a, b, start, reached >= 3))
    if (reached < 2) return
    // On a topic past voting everyone has voted; on one voting, not yet you.
    db.votes.push(
      ...people.slice(reached === 2 ? 1 : 0, CHOICES.length).map((p, i) => ({
        topic: topic.id,
        by: p.id,
        at: day(start + 20 + i),
        choice: CHOICES[i]!,
      })),
    )
  })
  return db
}

/** A paper's values, each with where it says so: the evidence paper's at the
 *  anchors beside it, another's at a page. */
function valuesOf(
  paper: Paper,
): [Field, string, Pick<Extraction, 'anchor' | 'page'>][] {
  if (paper.file === EVIDENCE) {
    return [
      ['participants', '1,284', { anchor: 'cohort' }],
      ['odds-ratio', '2.9', { anchor: 'or' }],
      ['ci-low', '1.9', { anchor: 'or' }],
      ['ci-high', '4.4', { anchor: 'or-earlier', page: 1 }],
    ]
  }
  const { pages } = paper
  const where = () => (pages ? { page: 1 + next(pages) } : {})
  const n = 120 + next(4000)
  const ratio = 0.4 + next(250) / 100
  return [
    ['participants', count(n), where()],
    ['events', count(Math.round((n * (5 + next(30))) / 100)), where()],
    ['odds-ratio', ratio.toFixed(2), where()],
    ['ci-low', (ratio * 0.7).toFixed(2), where()],
    ['ci-high', (ratio * 1.45).toFixed(2), where()],
  ]
}

/** One to three editions of a topic's protocol, each adding a criterion and a
 *  field. */
function protocolsOf(topic: Topic, start: number): ProtocolVersion[] {
  return Array.from({ length: 1 + next(3) }, (_, i) => ({
    id: `${topic.id}-v${i + 1}`,
    topic: topic.id,
    version: i + 1,
    by: topic.lead,
    at: day(start + i * 4),
    note: i === 0 ? 'First edition.' : `Adds “${CRITERIA[i + 2]}”.`,
    methods: `Two extractors read each paper independently.${i > 0 ? ' A third settles where they disagree.' : ''} Odds ratios are pooled with a random-effects model.`,
    criteria: CRITERIA.slice(0, 3 + i),
    fields: FIELD_KEYS.slice(0, 3 + i),
  }))
}

/** A resolved thread on the first protocol, and one on the first paper,
 *  resolved once the topic is signed off. */
function threadsOf(
  topic: Topic,
  paper: Paper,
  a: Person,
  b: Person,
  start: number,
  signed: boolean,
): Thread[] {
  return [
    {
      id: `${topic.id}-th-1`,
      topic: topic.id,
      about: 'The inclusion criteria',
      subject: { kind: 'protocol', id: `${topic.id}-v1` },
      comments: [
        {
          id: '1',
          by: a.id,
          at: day(start + 1),
          body: 'Should a paper with fewer than 50 participants count?',
        },
        {
          id: '2',
          by: topic.lead,
          at: day(start + 2),
          body: 'No: the protocol asks for 50 or more.',
        },
      ],
      resolved: { by: topic.lead, at: day(start + 2) },
    },
    {
      id: `${topic.id}-th-2`,
      topic: topic.id,
      about: `The participants in ${paper.cite}`,
      subject: { kind: 'paper', id: paper.id },
      comments: [
        {
          id: '1',
          by: b.id,
          at: day(start + 11),
          body: 'The abstract and the table give different counts.',
        },
        {
          id: '2',
          by: a.id,
          at: day(start + 12),
          body: 'The table counts everyone treated; the abstract, everyone enrolled.',
        },
      ],
      ...(signed && { resolved: { by: topic.lead, at: day(start + 25) } }),
    },
  ]
}
