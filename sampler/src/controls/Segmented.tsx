import { useState } from 'react'
import { Choice } from '@metacensus/library-ui'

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
      <Choice
        look="segments"
        label="Tracked"
        options={SPAN}
        value={value}
        onChange={setValue}
      />
      <p className="note">value: {value}</p>
    </div>
  )
}

/** Four stages, each with how many topics stand in it. */
export const STAGES = [
  { value: 'open', label: 'Open', count: 5 },
  { value: 'signed', label: 'Signed', count: 12 },
  { value: 'done', label: 'Done', count: 40 },
]
