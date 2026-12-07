import type { ContributorFlavor, Tone } from '@metacensus/library-ui'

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
}

export type Topic = {
  id: string
  title: string
  /** The review question. */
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
  /** A key of the anchors beside the paper's file, where it says so. */
  anchor?: string
  /** Where it says so, when no anchor holds the place. */
  page?: number
}

/** Two extractions of one field that differ; it holds publishing until
 *  someone settles the value. */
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

/** A discussion on a topic; open, it holds the topic's sign-off. */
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
  /** What changed, in a sentence. */
  note: string
  /** The methods, as prose. */
  methods: string
  /** What a paper must meet to be included. */
  criteria: string[]
}

export type Notify = 'votes' | 'threads' | 'disagreements' | 'stages'

export type Db = {
  /** The person using the app. */
  me: Person['id']
  /** What they are told about. */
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
