import { useState } from 'react'
import { Button, Odometer } from '@metacensus/library-ui'

/** A count with buttons that add and take away. */
export function Count({
  start = 41,
  step = 1,
}: {
  start?: number
  step?: number
}) {
  const [count, setCount] = useState(start)
  return (
    <div className="row">
      <Button
        variant="secondary"
        size="compact"
        onClick={() => setCount(count - step)}
      >
        −{step}
      </Button>
      <span className="figure">
        <Odometer value={count} /> papers
      </span>
      <Button
        variant="secondary"
        size="compact"
        onClick={() => setCount(count + step)}
      >
        +{step}
      </Button>
    </div>
  )
}

/** A share of agreement, five points at a time. */
export function Share() {
  const [share, setShare] = useState(0.62)
  const by = (step: number) =>
    setShare(Math.min(1, Math.max(0, Math.round((share + step) * 100) / 100)))
  return (
    <div className="row">
      <Button variant="secondary" size="compact" onClick={() => by(-0.05)}>
        −5%
      </Button>
      <span className="figure">
        <Odometer value={share} format={{ style: 'percent' }} /> agree
      </span>
      <Button variant="secondary" size="compact" onClick={() => by(0.05)}>
        +5%
      </Button>
    </div>
  )
}

/** 999 and 1,000, a press apart: a new place and its separator fade in. */
export function Thousand() {
  const [value, setValue] = useState(999)
  return (
    <div className="row">
      <Button
        variant="secondary"
        size="compact"
        onClick={() => setValue(value === 999 ? 1000 : 999)}
      >
        {value === 999 ? 'Add one' : 'Take one'}
      </Button>
      <span className="figure">
        <Odometer value={value} /> readers
      </span>
    </div>
  )
}
