import { useEffect, useState } from 'react'
import {
  Button,
  CheckIcon,
  IconButton,
  PlusIcon,
  Swap,
} from '@metacensus/library-ui'

/** True for 1.5 s after `set` is called. */
function useBriefly() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!on) return
    const timer = setTimeout(() => setOn(false), 1500)
    return () => clearTimeout(timer)
  }, [on])
  return [on, () => setOn(true)] as const
}

/** A button whose label swaps in place, holding the wider label's width. */
export function CopyLabel() {
  const [copied, copy] = useBriefly()
  return (
    <Button variant="secondary" onClick={copy}>
      <Swap
        value={copied ? 'copied' : 'copy'}
        reserve={['Copy link', 'Copied']}
      >
        {copied ? 'Copied' : 'Copy link'}
      </Swap>
    </Button>
  )
}

/** An icon that blurs through its change, plus becoming a check. */
export function AddIcon() {
  const [added, add] = useBriefly()
  return (
    <IconButton
      label="Add to the reading list"
      onClick={add}
      icon={
        <Swap value={added ? 'added' : 'add'} effect="blur">
          {added ? <CheckIcon /> : <PlusIcon />}
        </Swap>
      }
    />
  )
}

const STEPS = ['Draft', 'In review', 'Accepted', 'Published']

/** A stage that rolls up to the next and down to the one before. */
export function Roll() {
  const [step, setStep] = useState(0)
  const [effect, setEffect] = useState<'up' | 'down'>('up')
  const go = (by: number) => {
    setEffect(by > 0 ? 'up' : 'down')
    setStep((step + by + STEPS.length) % STEPS.length)
  }
  return (
    <div className="row">
      <Button variant="secondary" size="compact" onClick={() => go(-1)}>
        Back
      </Button>
      <strong>
        <Swap value={step} effect={effect} reserve={STEPS}>
          {STEPS[step]}
        </Swap>
      </strong>
      <Button variant="secondary" size="compact" onClick={() => go(1)}>
        Next
      </Button>
    </div>
  )
}
