import { useState } from 'react'
import { Button, ValueControl } from '@metacensus/library-ui'

const panel = <p>Pick a value here.</p>

export function Rest() {
  return (
    <ValueControl name="Scope" value="Whole study">
      {panel}
    </ValueControl>
  )
}

export function Proposed() {
  return (
    <ValueControl name="Scope" value="Whole study" proposal="Phase 2 only">
      {panel}
    </ValueControl>
  )
}

export function Previewing() {
  return (
    <ValueControl
      name="Scope"
      value="Whole study"
      proposal="Phase 2 only"
      previewing
    >
      {panel}
    </ValueControl>
  )
}

/** Previewing turns on and off, and the ring pulses each time it turns on. */
export function Toggled() {
  const [previewing, setPreviewing] = useState(false)
  return (
    <>
      <ValueControl
        name="Scope"
        value="Whole study"
        proposal="Phase 2 only"
        previewing={previewing}
      >
        {panel}
      </ValueControl>
      <Button variant="secondary" onClick={() => setPreviewing((p) => !p)}>
        {previewing ? 'Stop previewing' : 'Preview the proposal'}
      </Button>
    </>
  )
}
