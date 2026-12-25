import { useState } from 'react'
import { Choice } from '@metacensus/library-ui'

const ONLY = [
  { value: 'mine', label: 'Mine' },
  { value: 'flagged', label: 'Flagged' },
  { value: 'disagree', label: 'Disagreements' },
]

/** Pills, their pressed values shown. */
export function Tracked() {
  const [only, setOnly] = useState<string[]>(['flagged'])
  return (
    <div>
      <Choice
        look="pills"
        label="Only show"
        options={ONLY}
        value={only}
        onChange={setOnly}
      />
      <p className="note">pressed: {only.join(', ') || 'none'}</p>
    </div>
  )
}

/** The two side by side: any number on or off, against exactly one. */
export function Beside() {
  return (
    <div style={{ display: 'grid', gap: '1.5rem' }}>
      <Choice
        look="pills"
        label="Only show"
        options={ONLY}
        defaultValue={['mine']}
      />
      <Choice
        look="segments"
        label="Span"
        options={[
          { value: 'day', label: 'Day' },
          { value: 'week', label: 'Week' },
          { value: 'month', label: 'Month' },
        ]}
        defaultValue="week"
      />
    </div>
  )
}

/** One disabled, and a form that submits what is pressed. */
export function InForm() {
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <Choice
        look="pills"
        label="Licence"
        name="licence"
        options={[
          { value: 'cc-by', label: 'CC BY 4.0' },
          { value: 'cc0', label: 'CC0 1.0' },
          { value: 'odbl', label: 'ODbL 1.0', disabled: true },
        ]}
        defaultValue={['cc-by']}
      />
    </form>
  )
}
