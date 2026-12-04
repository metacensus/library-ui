import type { HTMLAttributes } from 'react'
import { StatusChip } from '../feedback/StatusChip.js'
import { cn } from '../foundations/cn.js'
import {
  ActorMark,
  ActorName,
  When,
  type Actor,
  type ActorWords,
  type Instant,
} from './actor.js'

export type AttributionStep = {
  kind: 'made' | 'changed' | 'checked'
  actor: Actor
  at: Instant
  /** 'Extracted', 'Entered', 'Accepted': Made, Changed or Checked by default. */
  verb?: string
  /** What this step left, or checked: '42%'. */
  value?: string
}

type AttributionProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> &
  ActorWords & {
    steps: AttributionStep[]
    /** Names the chain. */
    label?: string
    personChangedLabel?: string
    toolReplacedLabel?: string
    staleCheckLabel?: string
  }

const VERB = { made: 'Made', changed: 'Changed', checked: 'Checked' }

/** The flags steps, oldest first, raise: a person changed a tool's value, a
 *  tool replaced a person's, and the last check came before a change. */
function flags(steps: AttributionStep[]) {
  const sets = steps.filter((step) => step.kind !== 'checked')
  const previous = (i: number) => sets[i - 1]?.actor.kind
  const last = steps.map((step) => step.kind).lastIndexOf('checked')
  const check = steps[last]
  return {
    personChanged: sets.some(
      (step, i) =>
        step.kind === 'changed' &&
        step.actor.kind === 'person' &&
        previous(i) === 'tool',
    ),
    toolReplaced: sets.some(
      (step, i) => step.actor.kind === 'tool' && previous(i) === 'person',
    ),
    staleCheck:
      !!check &&
      steps
        .slice(last + 1)
        .some(
          ({ value }) =>
            value === undefined ||
            check.value === undefined ||
            value !== check.value,
        ),
  }
}

/** Where one value came from: each step that made, changed or checked it, by
 *  a person or a tool, in time order and in words, with a StatusChip for each
 *  flag its steps raise. */
export function Attribution({
  steps,
  label = 'Where this value came from',
  now,
  timeZone,
  toolLabel,
  personChangedLabel = "A person changed a tool's value",
  toolReplacedLabel = "A tool replaced a person's value",
  staleCheckLabel = 'Checked before the last change',
  className,
  ...props
}: AttributionProps) {
  const sorted = [...steps].sort(
    (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
  )
  const { personChanged, toolReplaced, staleCheck } = flags(sorted)
  const raised = (
    [
      [personChanged, 'neutral', personChangedLabel],
      [toolReplaced, 'caution', toolReplacedLabel],
      [staleCheck, 'caution', staleCheckLabel],
    ] as const
  ).filter(([on]) => on)
  return (
    <div className={cn('mc-attribution', className)} {...props}>
      <ol role="list" className="mc-attribution-steps" aria-label={label}>
        {sorted.map((step, i) => (
          <li key={i} data-kind={step.actor.kind}>
            <ActorMark actor={step.actor} />
            <span>
              {step.verb ?? VERB[step.kind]} by{' '}
              <ActorName actor={step.actor} toolLabel={toolLabel} />
              {step.value !== undefined && (
                <>
                  {': '}
                  <span className="mc-attribution-value">{step.value}</span>
                </>
              )}
              {', '}
              <When at={step.at} now={now} timeZone={timeZone} />
            </span>
          </li>
        ))}
      </ol>
      {raised.length > 0 && (
        <ul role="list" className="mc-attribution-flags">
          {raised.map(([, tone, words], i) => (
            <li key={i}>
              <StatusChip tone={tone}>{words}</StatusChip>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
