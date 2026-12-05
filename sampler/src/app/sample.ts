import type {
  AttributionStep,
  ContributorFlavor,
  Evidence,
  PersonActor,
  TimelineEvent,
  ToolActor,
} from '@metacensus/library-ui'
import type { Thread } from '../records/CommentThreads'
import { papers } from '../pdf/papers'

// Generated from a seeded word list: no real records, and every name is a
// placeholder.

export type Survey = {
  /** Its route: #/surveys/<id>. */
  id: string
  name: string
  country: string
  year: number
  status: 'Draft' | 'Fielding' | 'Closed'
  responses: number
  licence: string
  /** A Person's id. */
  steward: string
  /** A sampler paper's id: its questionnaire. */
  paper: string
  /** ISO date, for its citation. */
  published: string
  note: string
}

export type Person = {
  id: string
  name: string
  role: string
  flavor: ContributorFlavor
  bio: string
}

export type Sample = { surveys: Survey[]; people: Person[] }

const TOPICS = ['Housing', 'Health', 'Transit', 'Water', 'Schools', 'Work']
const COUNTRIES = ['Chile', 'Perú', 'Kenya', 'Japan', 'Ghana', 'Norway']
export const LICENCES = ['CC BY 4.0', 'CC0 1.0', 'ODbL 1.0']
const STATUSES = ['Draft', 'Fielding', 'Closed'] as const
const GIVEN = ['Alex', 'Blair', 'Casey', 'Drew', 'Emery', 'Finley', 'Gray']
const ROLES = ['Survey steward', 'Analyst', 'Field lead', 'Engineer']
const FLAVORS = ['quantitative', 'engineering', 'both'] as const

let seed = 11
const next = (n: number) => {
  seed = (seed * 16807) % 2147483647
  return seed % n
}
const pick = <T>(list: readonly T[]) => list[next(list.length)]!
const two = (n: number) => String(n).padStart(2, '0')

const people: Person[] = Array.from({ length: 9 }, (_, i) => {
  const role = pick(ROLES)
  return {
    id: `p-${i + 1}`,
    name: `${GIVEN[i % GIVEN.length]} Sample ${i + 1}`,
    role,
    flavor: pick(FLAVORS),
    bio: `A placeholder ${role.toLowerCase()} who looks after ${pick(TOPICS).toLowerCase()} surveys in ${pick(COUNTRIES)}. Every word of this bio is generated, and so is everyone on this page.`,
  }
})

const surveys: Survey[] = Array.from({ length: 48 }, (_, i) => {
  const year = 2012 + next(14)
  const survey = {
    id: `s-${i + 1}`,
    name: `${pick(TOPICS)} wave ${i + 1}`,
    country: pick(COUNTRIES),
    year,
    status: pick(STATUSES),
    responses: 200 + next(20000),
    licence: pick(LICENCES),
    steward: pick(people).id,
    paper: pick(papers).id,
    published: `${year}-${two(1 + next(12))}-${two(1 + next(28))}`,
  }
  return {
    ...survey,
    note: `Every household in ${survey.country} was asked the same questions. Responses are weighted to the ${year} census, and the questionnaire was piloted with ten households.`,
  }
})

/** A survey's details as the sample's other steward saved them, first, at
 *  10:41: another licence, and a sentence added to the note. */
export const savedFirst = (survey: Survey) => ({
  by: people[1]!,
  at: '10:41',
  survey: {
    ...survey,
    licence:
      LICENCES[(LICENCES.indexOf(survey.licence) + 1) % LICENCES.length]!,
    note: `${survey.note} Two regions were fielded a month late.`,
  },
})

/** A survey's threads between the sample's first two people: its note's,
 *  open, and its licence's, resolved. */
export function threadsOf(survey: Survey): Thread[] {
  const [a, b] = people.map((p): PersonActor => ({
    kind: 'person',
    name: p.name,
  }))
  return [
    {
      id: `${survey.id}-note`,
      about: 'The note',
      comments: [
        {
          id: '1',
          author: a!,
          at: '2026-12-01T10:40:00Z',
          body: `Is the ${survey.year} census the right weight for this wave?`,
        },
        {
          id: '2',
          author: b!,
          at: '2026-12-02T09:05:00Z',
          body: 'The questionnaire says so, but two regions were fielded a month late.',
        },
      ],
    },
    {
      id: `${survey.id}-licence`,
      about: 'The licence',
      comments: [
        {
          id: '1',
          author: b!,
          at: '2026-11-28T16:20:00Z',
          body: `Can we publish under ${survey.licence}?`,
        },
        {
          id: '2',
          author: a!,
          at: '2026-11-29T08:02:00Z',
          body: 'Yes: every respondent agreed to it.',
        },
      ],
      resolved: { by: a!, at: '2026-11-29T08:10:00Z' },
    },
  ]
}

/** One of a survey's answers, with where it came from. */
export type Answer = { id: string; label: string; steps: AttributionStep[] }

/** Something that happened to a survey; one about a thread names it. */
export type HistoryEvent = TimelineEvent & {
  /** A thread's id, which the event links to. */
  thread?: string
}

const EXTRACTOR: ToolActor = { kind: 'tool', name: 'extractor v3' }
const REEXTRACTOR: ToolActor = { kind: 'tool', name: 'extractor v4' }

/** A survey's answers and what happened to it, between the sample's first two
 *  people and two tools: the responses a person corrected, the response rate
 *  a tool re-read after it was checked, and the licence a person entered. */
export function historyOf(survey: Survey): {
  answers: Answer[]
  events: HistoryEvent[]
} {
  const [a, b] = people.map((p): PersonActor => ({
    kind: 'person',
    name: p.name,
  }))
  const count = (n: number) => n.toLocaleString('en')
  const rate = regionRates(survey).national.rate
  const read = survey.responses - 12
  return {
    answers: [
      {
        id: 'responses',
        label: 'Responses',
        steps: [
          {
            kind: 'made',
            actor: EXTRACTOR,
            at: '2026-11-26T08:12:00Z',
            verb: 'Extracted',
            value: count(read),
          },
          {
            kind: 'changed',
            actor: a!,
            at: '2026-11-27T10:40:00Z',
            value: count(survey.responses),
          },
          {
            kind: 'checked',
            actor: b!,
            at: '2026-11-28T09:05:00Z',
            value: count(survey.responses),
          },
        ],
      },
      {
        id: 'rate',
        label: 'National response rate',
        steps: [
          {
            kind: 'made',
            actor: EXTRACTOR,
            at: '2026-11-26T08:12:00Z',
            verb: 'Extracted',
            value: `${percent(rate)}%`,
          },
          {
            kind: 'checked',
            actor: b!,
            at: '2026-11-28T09:10:00Z',
            value: `${percent(rate)}%`,
          },
          {
            kind: 'changed',
            actor: REEXTRACTOR,
            at: '2026-11-30T07:30:00Z',
            verb: 'Re-extracted',
            value: `${percent(rate + 0.4)}%`,
          },
        ],
      },
      {
        id: 'licence',
        label: 'Licence',
        steps: [
          {
            kind: 'made',
            actor: b!,
            at: '2026-11-27T10:50:00Z',
            verb: 'Entered',
            value: survey.licence,
          },
          {
            kind: 'checked',
            actor: a!,
            at: '2026-11-28T09:20:00Z',
            value: survey.licence,
          },
        ],
      },
    ],
    events: [
      {
        id: 'extracted',
        at: '2026-11-26T08:12:00Z',
        actor: EXTRACTOR,
        act: 'extracted 2 answers from the questionnaire',
      },
      {
        id: 'responses',
        at: '2026-11-27T10:40:00Z',
        actor: a!,
        act: 'changed Responses',
        detail: `From ${count(read)} to ${count(survey.responses)}.`,
      },
      {
        id: 'licence-asked',
        at: '2026-11-28T16:20:00Z',
        actor: b!,
        act: 'commented on the licence',
        thread: `${survey.id}-licence`,
      },
      {
        id: 'licence-resolved',
        at: '2026-11-29T08:10:00Z',
        actor: a!,
        act: 'resolved the thread on the licence',
        thread: `${survey.id}-licence`,
      },
      {
        id: 'rate',
        at: '2026-11-30T07:30:00Z',
        actor: REEXTRACTOR,
        act: 're-extracted the national response rate',
        detail: `From ${percent(rate)}% to ${percent(rate + 0.4)}%.`,
      },
      {
        id: 'note-asked',
        at: '2026-12-01T10:40:00Z',
        actor: a!,
        act: 'commented on the note',
        thread: `${survey.id}-note`,
      },
      {
        id: 'note-answered',
        at: '2026-12-02T09:05:00Z',
        actor: b!,
        act: 'replied about the note',
        thread: `${survey.id}-note`,
      },
    ],
  }
}

export type RegionRate = {
  region: string
  /** The households asked. */
  invited: number
  /** Percent who responded, with its 95% confidence interval. */
  rate: number
  low: number
  high: number
}

const REGIONS = ['Northern', 'Southern', 'Eastern', 'Western', 'Central']
/** A percentage to one decimal, as every screen writes it. */
export const percent = (n: number) => n.toFixed(1)
const tenth = (n: number) => Math.round(n * 10) / 10

/** A rate of `invited` households, with its 95% interval (the normal approximation). */
const interval = (region: string, invited: number, rate: number) => {
  const half = 1.96 * Math.sqrt((rate * (100 - rate)) / invited)
  return {
    region,
    invited,
    rate: tenth(rate),
    low: tenth(Math.max(0, rate - half)),
    high: tenth(Math.min(100, rate + half)),
  }
}

/** A survey's response rate in each region and nationally, from its own seed
 *  so that the shared sample's draws, and the pages that read them, stay put. */
export function regionRates(survey: Survey) {
  let state = Number(survey.id.slice(2)) * 7919
  const draw = () => (state = (state * 16807) % 2147483647) / 2147483647
  const regions = REGIONS.map((region) => {
    const invited = Math.round(
      (survey.responses / REGIONS.length) * (0.7 + 0.6 * draw()),
    )
    return interval(region, invited, 45 + 40 * draw())
  })
  const invited = regions.reduce((sum, r) => sum + r.invited, 0)
  const rate = regions.reduce((sum, r) => sum + r.invited * r.rate, 0) / invited
  return { regions, national: interval('National', invited, rate) }
}

/** What the survey's questionnaire states of its summary: its country and
 *  year on the paper's first mark, its year again on page 1, where only the
 *  words sought are known, its responses on the second mark, and the census it
 *  is weighted to, which the paper does not state. */
export function evidenceOf(survey: Survey): Evidence {
  const paper = papers.find((p) => p.id === survey.paper)!
  const source = paper.sha256
  const [cover, responses] = paper.marks
  const year = String(survey.year)
  const weighting = `the ${year} census`
  return {
    sources: [
      {
        sha256: source,
        title: paper.title,
        cite: `${survey.name} questionnaire`,
        pdf: { url: `/papers/${paper.file}`, sha256: source },
      },
    ],
    places: [
      { id: 'questionnaire-cover', source, anchor: cover!.anchor },
      { id: 'questionnaire-year', source, page: 1, quote: year },
      { id: 'questionnaire-responses', source, anchor: responses!.anchor },
      {
        id: 'questionnaire-weighting',
        source,
        quote: `weighted to ${weighting}`,
      },
    ],
    subjects: [
      { id: 'country', label: 'Country', text: survey.country },
      { id: 'year', label: 'Year', text: year },
      {
        id: 'responses',
        label: 'Responses',
        text: survey.responses.toLocaleString('en'),
      },
      { id: 'weighting', label: 'Weighted to', text: weighting },
    ],
    links: [
      ['country', 'questionnaire-cover'],
      ['year', 'questionnaire-cover'],
      ['year', 'questionnaire-year'],
      ['responses', 'questionnaire-responses'],
      ['weighting', 'questionnaire-weighting'],
    ].map(([subject, place]) => ({
      subject: subject!,
      place: place!,
      relation: 'locates',
    })),
  }
}

/** The sample, after a short wait, as an app's first fetch. */
export const fetchSample = () =>
  new Promise<Sample>((resolve) =>
    setTimeout(() => resolve({ surveys, people }), 600),
  )
