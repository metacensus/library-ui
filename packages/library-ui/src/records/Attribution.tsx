import type { HTMLAttributes } from 'react'
import { StatusChip } from '../feedback/StatusChip.js'
import { cn } from '../foundations/cn.js'
import {
  ActorMark,
  ActorName,
  When,
  byTime,
  type Actor,
  type ActorProps,
  type Instant,
} from './actor.js'

export type AttributionStep = {
  kind: 'made' | 'changed' | 'checked'
  actor: Actor
  at: Instant
  verb?: string
  value?: string
}

type AttributionProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> &
  ActorProps & {
    steps: AttributionStep[]
    label?: string
    personChangedLabel?: string
    toolReplacedLabel?: string
    staleCheckLabel?: string
  }

const VERB = { made: 'Made', changed: 'Changed', checked: 'Checked' }

function flags(sorted: AttributionStep[]) {
  const sets = sorted.filter((step) => step.kind !== 'checked')
  const previous = (i: number) => sets[i - 1]?.actor.kind
  const last = sorted.map((step) => step.kind).lastIndexOf('checked')
  const check = sorted[last]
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
      sorted
        .slice(last + 1)
        .some(({ value }) => value === undefined || value !== check.value),
  }
}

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
  const sorted = [...steps].sort(byTime)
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
          <li key={i} className="mc-actor-said" data-kind={step.actor.kind}>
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
