import { useState, type CSSProperties } from 'react'
import { Button, Notice } from '@metacensus/library-ui'

const CORNERS = [
  ['top left', 'From the top left'],
  ['top right', 'From the top right'],
  ['bottom left', 'From the bottom left'],
  ['bottom right', 'From the bottom right'],
] as const

/** `.mc-grow` from each of four origins, as `--mc-origin` sets it; each press
 *  grows the panel again. */
export function Grow() {
  const [shown, setShown] = useState<{ origin: string; round: number }>()
  return (
    <div className="grow-demo">
      <div className="row">
        {CORNERS.map(([origin, label]) => (
          <Button
            key={origin}
            variant="secondary"
            size="compact"
            onClick={() => setShown({ origin, round: (shown?.round ?? 0) + 1 })}
          >
            {label}
          </Button>
        ))}
      </div>
      <div className="grow-stage">
        {shown && (
          <div
            key={shown.round}
            className="grow-panel mc-grow"
            data-entering=""
            style={{ '--mc-origin': shown.origin } as CSSProperties}
            onAnimationEnd={(event) =>
              event.currentTarget.removeAttribute('data-entering')
            }
          >
            Grown from the {shown.origin}
          </div>
        )}
      </div>
    </div>
  )
}

/** `.mc-rise` on a notice that mounts. */
export function Rise() {
  const [round, setRound] = useState(0)
  return (
    <div className="stack">
      <Button
        variant="secondary"
        size="compact"
        onClick={() => setRound(round + 1)}
      >
        Show a notice
      </Button>
      {round > 0 && (
        <Notice key={round} tone="info" className="mc-rise">
          Saved {round === 1 ? 'once' : `${round} times`}.
        </Notice>
      )}
    </div>
  )
}

/** `.mc-lift`, lifted while `data-lifted` is set. */
export function Lift() {
  const [lifted, setLifted] = useState(false)
  return (
    <div className="row">
      <div className="lift-card mc-lift" data-lifted={lifted ? '' : undefined}>
        A card
      </div>
      <Button
        variant="secondary"
        size="compact"
        aria-pressed={lifted}
        onClick={() => setLifted(!lifted)}
      >
        Lift
      </Button>
    </div>
  )
}
