import { useState } from 'react'
import {
  Compare,
  type CompareField,
  type CompareResolution,
} from '@metacensus/library-ui'

export const REVIEWERS = [
  { name: 'Reviewer A', pick: 'A’s' },
  { name: 'Reviewer B', pick: 'B’s' },
] as const

const NOTE = 'Severe toxicity was 46% in carriers against 22% in non-carriers'

export const REVIEW: CompareField[] = [
  {
    id: 'verdict',
    label: 'Verdict',
    kind: 'value',
    values: ['Supports', 'Qualifies'],
  },
  {
    id: 'level',
    label: 'Level of evidence',
    kind: 'value',
    values: ['1B', '1B'],
  },
  {
    id: 'cohort',
    label: 'Cohort size',
    kind: 'value',
    values: ['1,284', '1,284'],
  },
  {
    id: 'note',
    label: 'Note',
    kind: 'text',
    values: [
      `${NOTE}, consistent with the guideline. Table 1 gives the counts.`,
      `${NOTE}, but the cohort was not randomised. Table 1 gives the counts by starting dose.`,
    ],
  },
  {
    id: 'passages',
    label: 'Linked passages',
    kind: 'list',
    values: [
      ['Abstract, p. 1', 'Table 1, p. 2', 'Results, p. 2'],
      ['Abstract, p. 1', 'Table 1, p. 2', 'Discussion, p. 2'],
    ],
  },
]

export function Reviewed() {
  const [value, setValue] = useState<CompareResolution>({})
  return (
    <Compare
      versions={REVIEWERS}
      fields={REVIEW}
      value={value}
      onChange={setValue}
      level={4}
      keepAll={['Keep all A’s', 'Take all B’s']}
    />
  )
}
