import { useState } from 'react'
import { Button, Disclosure, Field, Input, Label } from '@metacensus/library-ui'

/** A Disclosure open by default, which Mount again inserts anew: its
 *  content shows still each time, and rises when the reader opens it. */
export default function OpenByDefault() {
  const [round, setRound] = useState(0)
  return (
    <div className="stack">
      <Button
        variant="secondary"
        size="compact"
        onClick={() => setRound((n) => n + 1)}
      >
        Mount again
      </Button>
      <Disclosure key={round} label="More options" defaultOpen>
        <Field>
          <Label>Protocol</Label>
          <Input name="feel-protocol" />
        </Field>
      </Disclosure>
    </div>
  )
}
