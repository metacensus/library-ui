import { useId, useState } from 'react'
import { Button, CheckIcon, PlusIcon } from '@metacensus/library-ui'

/** A pretend request: pending for a moment, done, then idle again. */
function useSend() {
  const [state, setState] = useState<'idle' | 'pending' | 'done'>('idle')
  const press = () => {
    setState('pending')
    setTimeout(() => {
      setState('done')
      setTimeout(() => setState('idle'), 1500)
    }, 1200)
  }
  return { state, onClick: press }
}

/** A press sends; it answers pending, then done, at the width of its widest
 *  state, and goes back to idle. */
export function Sending() {
  const invite = useSend()
  const topic = useSend()
  return (
    <div className="row">
      <Button {...invite} pendingLabel="Sending invite" doneLabel="Invite sent">
        Send invite
      </Button>
      <Button
        {...topic}
        variant="secondary"
        icon={<PlusIcon />}
        pendingLabel="Adding"
        doneLabel="Added"
      >
        Add topic
      </Button>
    </div>
  )
}

export function Icons() {
  return (
    <div className="row">
      <Button icon={<PlusIcon />}>New topic</Button>
      <Button variant="secondary" iconEnd={<CheckIcon />}>
        Mark done
      </Button>
      <Button variant="text" icon={<PlusIcon />}>
        Add a note
      </Button>
    </div>
  )
}

/** Disabled to the eye and the press, but reachable, with its reason. */
export function Soft() {
  const why = useId()
  return (
    <div className="grid">
      <div className="row">
        <Button softDisabled aria-describedby={why}>
          Publish version 3
        </Button>
      </div>
      <p id={why} className="note">
        Every differing field needs a version kept first.
      </p>
    </div>
  )
}
