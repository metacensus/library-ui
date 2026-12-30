import { z } from 'zod'
import type { ContributorFlavor } from '@metacensus/library-ui'
import type { Person } from '../../../server/model'

/** Each role, with what it does here. */
export const ROLES: { value: Person['role']; description: string }[] = [
  {
    value: 'Lead reviewer',
    description: 'Leads a topic: scopes it, opens voting and signs it off.',
  },
  { value: 'Extractor', description: 'Reads the values from each paper.' },
  {
    value: 'Methodologist',
    description: 'Writes the protocol and checks how each paper was run.',
  },
  {
    value: 'Statistician',
    description: 'Pools the values and checks the analysis.',
  },
]

/** Each kind of work, with who does it. */
export const FLAVORS: {
  value: ContributorFlavor
  label: string
  description: string
}[] = [
  {
    value: 'quantitative',
    label: 'Quantitative science',
    description: 'Weighs the evidence.',
  },
  {
    value: 'engineering',
    label: 'Engineering',
    description: 'Builds the tools the reviews run on.',
  },
  { value: 'both', label: 'Both', description: 'Weighs and builds.' },
]

/** An invite as the form sends it, folded to what the records hold. */
export const inviteSchema = z.object({
  name: z.string().trim().min(1, 'Enter their name.'),
  // The shared rule compares emails exactly, so the form folds the case.
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email('Enter an email address, such as name@example.org.')),
  role: z.enum(ROLES.map(({ value }) => value)),
  flavor: z.enum(FLAVORS.map(({ value }) => value)),
  bio: z.string().trim(),
  topics: z.array(z.string()),
})
