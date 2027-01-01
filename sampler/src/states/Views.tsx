import { useState } from 'react'
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Meter,
  Notice,
  StatusLine,
  Stepper,
} from '@metacensus/library-ui'

/** A Notice the reader dismisses: it fades out, and a button brings it back. */
export function Dismissible() {
  const [shown, setShown] = useState(true)
  return shown ? (
    <Notice
      tone="info"
      title="Voting opens on Monday"
      onDismiss={() => setShown(false)}
    >
      Each reviewer gets one vote per topic.
    </Notice>
  ) : (
    <Button variant="secondary" onClick={() => setShown(true)}>
      Show the notice again
    </Button>
  )
}

/** A LoadingState whose wait turns long after 3 seconds, with a retry. */
export function Slow() {
  const [key, setKey] = useState(0)
  return (
    <LoadingState
      key={key}
      label="Loading papers"
      slowAfter={3000}
      onRetry={() => setKey((k) => k + 1)}
    />
  )
}

/** A LoadingState over a view it keeps while a refetch runs, 2 seconds each
 *  press: the view dims under a bar, then eases back. */
export function Refetch() {
  const [loading, setLoading] = useState(false)
  const refetch = () => {
    setLoading(true)
    setTimeout(() => setLoading(false), 2000)
  }
  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <Button variant="secondary" aria-disabled={loading} onClick={refetch}>
        Refetch
      </Button>
      <LoadingState label="Loading papers" loading={loading}>
        <ul style={{ margin: 0 }}>
          <li>Reading habits, 2024</li>
          <li>Panel attrition</li>
          <li>Survey mode effects</li>
        </ul>
      </LoadingState>
    </div>
  )
}

const VIEWS = ['loading', 'empty', 'error', 'loaded'] as const

/** One view moving between its states, each holding the same block size. */
export function Reserved() {
  const [at, setAt] = useState(0)
  const view = VIEWS[at]!
  const reserve = '12rem'
  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <Button
        variant="secondary"
        onClick={() => setAt((at + 1) % VIEWS.length)}
      >
        Next state: {VIEWS[(at + 1) % VIEWS.length]}
      </Button>
      {view === 'loading' && (
        <LoadingState label="Loading papers" shape="rows" reserve={reserve} />
      )}
      {view === 'empty' && (
        <EmptyState
          title="No papers yet"
          reserve={reserve}
          action={<Button href="#reserved">Upload a paper</Button>}
        >
          Papers you upload appear here.
        </EmptyState>
      )}
      {view === 'error' && (
        <ErrorState reserve={reserve} onRetry={() => setAt(0)}>
          The papers did not load: the server did not answer.
        </ErrorState>
      )}
      {view === 'loaded' && (
        <ul style={{ minBlockSize: reserve, margin: 0 }}>
          <li>Reading habits, 2024</li>
          <li>Panel attrition</li>
          <li>Survey mode effects</li>
        </ul>
      )}
    </div>
  )
}

const STEPS = ['Draft', 'Fielding', 'Voting', 'Review', 'Published']

/** A Stepper moved by its buttons: a step done blurs into a check, and the
 *  last fills the bar one step after another. */
export function Advancing() {
  const [current, setCurrent] = useState(2)
  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <Stepper label="Topic’s progress" steps={STEPS} current={current} />
      <div className="row">
        <Button
          variant="secondary"
          aria-disabled={current === 0}
          onClick={() => current > 0 && setCurrent(current - 1)}
        >
          Back a step
        </Button>
        <Button
          variant="secondary"
          aria-disabled={current === STEPS.length}
          onClick={() => current < STEPS.length && setCurrent(current + 1)}
        >
          Next step
        </Button>
      </div>
    </div>
  )
}

/** A Meter toward a quorum, moved by its buttons. */
export function Quorum() {
  const [votes, setVotes] = useState(2)
  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <Meter
        label="Votes toward the quorum"
        value={votes}
        max={8}
        goal={5}
        tone={votes >= 5 ? 'positive' : 'progress'}
      />
      <div className="row">
        <Button
          variant="secondary"
          aria-disabled={votes === 0}
          onClick={() => votes > 0 && setVotes(votes - 1)}
        >
          Remove a vote
        </Button>
        <Button
          variant="secondary"
          aria-disabled={votes === 8}
          onClick={() => votes < 8 && setVotes(votes + 1)}
        >
          Add a vote
        </Button>
      </div>
    </div>
  )
}

const LINES = {
  idle: 'Nothing to save yet.',
  busy: 'Saving your answer.',
  done: 'Saved. Your answer is up to date.',
  failed: 'Not saved: the connection dropped.',
} as const

/** A StatusLine moved through its states: its glyph blurs and its words cross
 *  in place. Every other save fails. */
export function Cycling() {
  const [state, setState] = useState<keyof typeof LINES>('idle')
  const [saves, setSaves] = useState(0)
  return (
    <div className="row">
      <Button
        variant="secondary"
        onClick={() => {
          setState('busy')
          setSaves(saves + 1)
          setTimeout(() => setState(saves % 2 ? 'failed' : 'done'), 1200)
        }}
      >
        Save
      </Button>
      <StatusLine
        state={state}
        fix={
          <Button
            variant="secondary"
            size="compact"
            onClick={() => setState('idle')}
          >
            Try again
          </Button>
        }
      >
        {LINES[state]}
      </StatusLine>
    </div>
  )
}
