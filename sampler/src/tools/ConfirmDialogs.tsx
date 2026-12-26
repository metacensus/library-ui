import { useState } from 'react'
import {
  Button,
  ConfirmDialog,
  StatusLine,
  Stepper,
} from '@metacensus/library-ui'

const STEPS = ['Draft', 'Fielding', 'Closed']

/** A workflow step: a Button opens a ConfirmDialog, its result said by a
 *  StatusLine after the Button, and the Stepper only shows where the survey is. */
export function Step({ danger }: { danger?: boolean }) {
  const [asking, setAsking] = useState(false)
  const [current, setCurrent] = useState(1)
  const closed = current === STEPS.length - 1
  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <Stepper label="Survey’s progress" steps={STEPS} current={current} />
      <div className="row">
        <Button
          variant="secondary"
          aria-disabled={closed}
          onClick={() => !closed && setAsking(true)}
        >
          Close survey
        </Button>
        <StatusLine state={closed ? 'done' : 'idle'}>
          {closed
            ? 'Closed. It no longer collects responses.'
            : 'Fielding. It collects responses.'}
        </StatusLine>
      </div>
      <ConfirmDialog
        open={asking}
        title="Close this survey?"
        confirmLabel="Close survey"
        danger={danger}
        onClose={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false)
          setCurrent(STEPS.length - 1)
        }}
      >
        <p>It stops collecting responses, and cannot be reopened.</p>
      </ConfirmDialog>
    </div>
  )
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** A step that runs: the confirm says it is under way, then done, and the
 *  dialog closes; the first attempt fails, and stays open with its retry. */
export function Async() {
  const [asking, setAsking] = useState(false)
  const [tries, setTries] = useState(0)
  const [deleted, setDeleted] = useState(false)
  return (
    <div className="row">
      <Button
        variant="secondary"
        danger
        aria-disabled={deleted}
        onClick={() => !deleted && setAsking(true)}
      >
        Delete panel
      </Button>
      <StatusLine state={deleted ? 'done' : 'idle'}>
        {deleted ? 'Deleted.' : 'The first delete fails; the retry works.'}
      </StatusLine>
      <ConfirmDialog
        open={asking}
        title="Delete this panel?"
        confirmLabel="Delete panel"
        pendingLabel="Deleting"
        doneLabel="Deleted"
        danger
        onClose={() => setAsking(false)}
        onConfirm={async () => {
          await wait(1200)
          setTries((n) => n + 1)
          if (tries === 0) throw new Error('The server did not answer.')
          setDeleted(true)
        }}
      >
        <p>Its 240 panelists leave every survey that uses it.</p>
      </ConfirmDialog>
    </div>
  )
}

/** A step that cannot go ahead: a ConfirmDialog with no confirm, one button. */
export function Refused() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Delete panel
      </Button>
      <ConfirmDialog
        open={open}
        title="This panel can't be deleted"
        onClose={() => setOpen(false)}
      >
        <p>Two surveys still use it. Remove it from them first.</p>
      </ConfirmDialog>
    </>
  )
}
