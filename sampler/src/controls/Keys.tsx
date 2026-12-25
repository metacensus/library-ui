import { useState, type ComponentProps } from 'react'
import {
  Button,
  Field,
  KeyControl,
  Label,
  Select,
} from '@metacensus/library-ui'

const PRESETS: Record<string, ComponentProps<typeof KeyControl>> = {
  'ready, with a link': { state: 'ready', href: '#key-control' },
  'ready, with no link': { state: 'ready' },
  unset: { state: 'unset', href: '#key-control' },
  "the app's own words": {
    state: 'ready',
    href: '#key-control',
    readyLabel: 'Signing on',
    title: 'Signing',
    linkLabel: 'Read about passkeys',
    children: <p>Each marked button signs its record with your passkey.</p>,
  },
}

/** The live control at the bottom-end corner, in the state picked, beside
 *  Buttons that sign and one that does not. */
export function Keys() {
  const [name, setName] = useState('ready, with a link')
  return (
    <div className="row">
      <Field>
        <Label>State</Label>
        <Select value={name} onChange={(e) => setName(e.target.value)}>
          {Object.keys(PRESETS).map((key) => (
            <option key={key}>{key}</option>
          ))}
        </Select>
      </Field>
      <Button badges={['user-signature']}>Record value</Button>
      <Button
        variant="secondary"
        size="compact"
        badges={['user-signature', 'hash-chain']}
      >
        Publish version 3
      </Button>
      <Button variant="secondary">Cancel</Button>
      <KeyControl {...PRESETS[name]!} />
    </div>
  )
}
