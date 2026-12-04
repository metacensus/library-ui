import type { ContributorFlavor, PersonActor } from '@metacensus/library-ui'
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

/** The sample, after a short wait, as an app's first fetch. */
export const fetchSample = () =>
  new Promise<Sample>((resolve) =>
    setTimeout(() => resolve({ surveys, people }), 600),
  )
