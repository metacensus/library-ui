import { z } from 'zod'
import type { ContributorFlavor } from '@metacensus/library-ui'
import type { Person } from '../../../server/model'
import { ROLES as SEED_ROLES } from '../../../server/seed'

/** The seed lists Extractor twice to weight it. */
export const ROLES: Person['role'][] = [...new Set(SEED_ROLES)]

export const FLAVORS: { value: ContributorFlavor; label: string }[] = [
  { value: 'quantitative', label: 'Quantitative science' },
  { value: 'engineering', label: 'Engineering' },
  { value: 'both', label: 'Both' },
]

export const inviteSchema = z.object({
  name: z.string().trim().min(1, 'Enter their name.'),
  // The shared rule compares emails exactly, so the form folds the case.
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email('Enter an email address, such as name@example.org.')),
  role: z.enum(ROLES),
  flavor: z.enum(FLAVORS.map(({ value }) => value)),
  bio: z.string().trim(),
  topics: z.array(z.string()),
})

export type Invite = z.infer<typeof inviteSchema>
