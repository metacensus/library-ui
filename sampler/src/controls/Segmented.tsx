import { useState } from 'react'
import { SegmentedControl } from '@metacensus/library-ui'

type Span = 'day' | 'week' | 'month'

export const SPAN: { value: Span; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
]

export function Tracked() {
  const [value, setValue] = useState<Span>('month')
  return (
    <div>
      <SegmentedControl
        label="Tracked"
        options={SPAN}
        value={value}
        onChange={setValue}
      />
      <p className="note">value: {value}</p>
    </div>
  )
}

export const STAGES = [
  { value: 'scoping', label: 'Scoping' },
  { value: 'extracting', label: 'Extracting' },
  { value: 'voting', label: 'Voting' },
  { value: 'sign-off', label: 'Sign-off' },
  { value: 'published', label: 'Published' },
  { value: 'archived', label: 'Archived' },
]
