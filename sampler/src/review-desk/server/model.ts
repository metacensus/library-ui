import type { ContributorFlavor, Tone } from '@metacensus/library-ui'
import type { PdfAnchor } from '@metacensus/library-ui/pdf'

// Everything Review desk holds, as the fake server keeps it in sessionStorage.
// A record names another by its id; times are ISO instants.

/** The steps a topic moves through, in order, each as a chip says it. */
export const STAGES = {
  scoping: { label: 'Scoping', tone: 'neutral' },
  extracting: { label: 'Extracting', tone: 'progress' },
  voting: { label: 'Voting', tone: 'progress' },
  'signed-off': { label: 'Signed off', tone: 'positive' },
  published: { label: 'Published', tone: 'positive' },
} as const satisfies Record<string, { label: string; tone: Tone }>
export type Stage = keyof typeof STAGES

/** Who did something, and when. */
export type Stamp = { by: Person['id']; at: string }

export type Person = {
  id: string
  name: string
  role: 'Lead reviewer' | 'Extractor' | 'Methodologist' | 'Statistician'
  flavor: ContributorFlavor
  email: string
  bio: string
  /** Topics it names beyond the ones they lead or extract in. */
  topics?: Topic['id'][]
}

export type Topic = {
  id: string
  title: string
  question: string
  /** What its vote decides. */
  motion: string
  lead: Person['id']
  /** Each stage it entered, oldest first: the last is where it is. */
  stages: (Stamp & { stage: Stage })[]
}

export type Paper = {
  id: string
  topic: Topic['id']
  title: string
  /** The short in-text form: 'Example et al. 2026'. */
  cite: string
  year: number
  /** Its PDF under the sampler's /papers/ or /evidence/; absent, it has none. */
  file?: string
  /** How many pages its file has; absent with no file. */
  pages?: number
}

/** What a paper reports that a review extracts, each by its label. */
export const FIELDS = {
  participants: 'Participants',
  events: 'Participants with the outcome',
  'odds-ratio': 'Odds ratio',
  'ci-low': '95% CI, lower',
  'ci-high': '95% CI, upper',
} as const
export type Field = keyof typeof FIELDS

/** One value an extractor read from a paper. */
export type Extraction = Stamp & {
  id: string
  paper: Paper['id']
  field: Field
  /** As the paper prints it: '1,284', '2.9'. */
  value: string
  /** Where it says so: a key of the anchors beside the paper's file, or the
   *  passage the extractor selected in it. */
  anchor?: string | PdfAnchor
  /** Where it says so, when no anchor holds the place. */
  page?: number
}

/** Two extractions of one field that differ. */
export type Disagreement = {
  id: string
  paper: Paper['id']
  field: Field
  extractions: [Extraction['id'], Extraction['id']]
  resolved?: Stamp & { value: string }
}

export type Choice = 'for' | 'against' | 'abstain'

/** A person's vote on a topic's motion; a later one replaces it. */
export type Vote = Stamp & { topic: Topic['id']; choice: Choice }

/** What a thread is about, when it is about one record. */
export type Subject =
  | { kind: 'paper'; id: Paper['id'] }
  | { kind: 'extraction'; id: Extraction['id'] }
  | { kind: 'protocol'; id: ProtocolVersion['id'] }

export type Comment = Stamp & { id: string; body: string }

/** A discussion on a topic. */
export type Thread = {
  id: string
  topic: Topic['id']
  /** Its heading: 'The exclusion of scans'. */
  about: string
  subject?: Subject
  comments: Comment[]
  resolved?: Stamp
}

/** One edition of a topic's protocol; the highest `version` is current. */
export type ProtocolVersion = Stamp & {
  id: string
  topic: Topic['id']
  version: number
  note: string
  methods: string
  /** What a paper must meet to be included. */
  criteria: string[]
  /** What an extractor reads from each paper; at least one. */
  fields: Field[]
}

/** What the desk toasts when it happens. */
export const NOTIFY = ['threads', 'disagreements'] as const
export type Notify = (typeof NOTIFY)[number]

/** The kinds of a stored set that the desk knows. */
export const known = (stored: string[]) =>
  NOTIFY.filter((kind) => stored.includes(kind))

export type Db = {
  me: Person['id']
  notify: Notify[]
  people: Person[]
  topics: Topic[]
  papers: Paper[]
  extractions: Extraction[]
  disagreements: Disagreement[]
  votes: Vote[]
  threads: Thread[]
  protocols: ProtocolVersion[]
}
