import { useState } from 'react'
import { Checklist } from '@metacensus/library-ui'

export const STEPS = [
  { label: 'Draft the codebook', done: true },
  { label: 'Pilot the questions with ten households', done: true },
  {
    label:
      'Field the survey in every region, a long step that wraps beside its mark and never runs under it',
    done: false,
  },
  {
    label: 'Weight the responses',
    done: false,
    href: '#weights',
    detail: 'Needs the census totals for every region.',
  },
  { label: 'Publish the release notes', done: false },
]

export function Togglable() {
  const [items, setItems] = useState(STEPS)
  return (
    <Checklist
      items={items}
      onToggle={(index, done) =>
        setItems(
          items.map((item, i) => (i === index ? { ...item, done } : item)),
        )
      }
    />
  )
}
