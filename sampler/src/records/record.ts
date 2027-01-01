import { Chip } from '@metacensus/library-ui'
import { createElement as h } from 'react'

// React nodes, not Astro markup: a value is a prop, and Astro renders no JSX passed as one.
export const ITEMS = [
  { label: 'Title', value: 'Household survey, wave 3' },
  {
    label: 'Steward',
    value: h('a', { href: '#record', className: 'sampler-own' }, 'Ada Sample'),
  },
  { label: 'Licence', value: h(Chip, { family: 'blue' }, 'CC BY 4.0') },
  { label: 'Updated', value: '2026-11-20' },
  { label: 'Open issues', value: 0 },
  { label: 'Funding', value: null },
  {
    label: 'Source',
    value: 'https://example.org/archive/surveys/household/wave-3/release-notes',
  },
]
