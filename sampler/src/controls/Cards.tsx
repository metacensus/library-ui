import { useRef, useState } from 'react'
import { Button, Choice, StatusLine } from '@metacensus/library-ui'

export const VERDICTS = [
  {
    value: 'supports',
    label: 'Supports',
    description: 'Says what the claim says, in this population.',
    tone: 'positive',
  },
  {
    value: 'qualifies',
    label: 'Qualifies',
    description: 'Agrees, but only in part or with a caveat.',
    tone: 'progress',
  },
  {
    value: 'weak',
    label: 'Weakly related',
    description: 'Touches the claim without testing it.',
    tone: 'caution',
  },
  {
    value: 'contradicts',
    label: 'Contradicts',
    description: 'Says the opposite, or finds no effect.',
    tone: 'problem',
  },
  {
    value: 'unrelated',
    label: 'Not about this',
    description: 'About something else; drop the link.',
    tone: 'neutral',
  },
] as const

type Save = 'idle' | 'busy' | 'done' | 'failed'

/** A save an app makes when a choice settles. Each commit supersedes the one
 *  before it, so a slow answer to an old choice never says its state over a
 *  newer one's. `send` is the app's request. */
export function useSave<V extends string>(send: (value: V) => Promise<void>) {
  const [state, setState] = useState<Save>('idle')
  const [last, setLast] = useState<V | null>(null)
  const newest = useRef(0)
  const commit = (value: V) => {
    const mine = ++newest.current
    setLast(value)
    setState('busy')
    send(value).then(
      () => mine === newest.current && setState('done'),
      () => mine === newest.current && setState('failed'),
    )
  }
  return { state, commit, retry: () => last && commit(last) }
}

/** A pretend request: slow, and failing the first time a value is sent. */
export function pretendSend(failsFirst?: string) {
  const failed = new Set<string>()
  return (value: string) =>
    new Promise<void>((resolve, reject) =>
      setTimeout(() => {
        if (value === failsFirst && !failed.has(value)) {
          failed.add(value)
          reject(new Error('The connection dropped.'))
        } else resolve()
      }, 900),
    )
}

/** A group that settles on a click, Space, Enter or leaving it, with its state
 *  said after it. */
export function Committing() {
  const [verdict, setVerdict] = useState<
    (typeof VERDICTS)[number]['value'] | null
  >(null)
  const [send] = useState(() => pretendSend('unrelated'))
  const { state, commit, retry } = useSave(send)
  const words = {
    idle: 'Nothing saved yet. Choose a card.',
    busy: 'Saving your verdict.',
    done: 'Saved. Your verdict is up to date.',
    failed: 'Not saved: the connection dropped. Your choice is still here.',
  }
  return (
    <div style={{ display: 'grid', gap: '0.75rem' }}>
      <Choice
        look="cards"
        label="What does this passage do for the claim?"
        name="verdict"
        options={VERDICTS}
        value={verdict}
        onChange={setVerdict}
        onCommit={commit}
        aria-describedby="verdict-status"
      />
      <StatusLine
        id="verdict-status"
        state={state}
        fix={
          <Button variant="secondary" onClick={retry}>
            Try again
          </Button>
        }
      >
        {words[state]}
      </StatusLine>
    </div>
  )
}

/** A group of cards that submits with its form, one card turned off. */
export function InForm() {
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <Choice
        look="cards"
        label="Verdict"
        name="verdict"
        options={VERDICTS.map((v) =>
          v.value === 'weak' ? { ...v, disabled: true } : v,
        )}
        defaultValue="qualifies"
      />
    </form>
  )
}
