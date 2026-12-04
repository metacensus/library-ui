import type { ContributorFlavor } from '@metacensus/library-ui'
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

/** The sample, after a short wait, as an app's first fetch. */
export const fetchSample = () =>
  new Promise<Sample>((resolve) =>
    setTimeout(() => resolve({ surveys, people }), 600),
  )
