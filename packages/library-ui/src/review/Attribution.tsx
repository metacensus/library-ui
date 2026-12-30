import type { HTMLAttributes } from 'react'
import { StatusChip } from '../status/StatusChip.js'
import { cn } from '../ground/cn.js'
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

/** The steps each flag sits on, by index: `personChanged` on a person's
 *  change after a tool's step, `toolReplaced` on a tool's step after a
 *  person's, `staleCheck` on the last check when a later step sets another
 *  value, or -1; and `current`, the last step that set the value. */
function flags(sorted: AttributionStep[]) {
  const sets = sorted.flatMap((step, i) =>
    step.kind === 'checked' ? [] : [{ step, i }],
  )
  const on = (
    raises: (step: AttributionStep, before?: Actor['kind']) => boolean,
  ) =>
    new Set(
      sets
        .filter(({ step }, n) => raises(step, sets[n - 1]?.step.actor.kind))
        .map(({ i }) => i),
    )
  const last = sorted.map((step) => step.kind).lastIndexOf('checked')
  const check = sorted[last]
  const stale =
    !!check &&
    sorted
      .slice(last + 1)
      .some(({ value }) => value === undefined || value !== check.value)
  return {
    personChanged: on(
      (step, before) =>
        step.kind === 'changed' &&
        step.actor.kind === 'person' &&
        before === 'tool',
    ),
    toolReplaced: on(
      (step, before) => step.actor.kind === 'tool' && before === 'person',
    ),
    staleCheck: stale ? last : -1,
    current: sets.at(-1)?.i ?? -1,
  }
}

/** Where one value came from: each step that made, changed or checked it, in
 *  time order, the current value in ink and each flag on the step it
 *  concerns. */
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
  const { personChanged, toolReplaced, staleCheck, current } = flags(sorted)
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
                  <span
                    className="mc-attribution-value"
                    data-current={i === current ? '' : undefined}
                  >
                    {step.value}
                  </span>
                </>
              )}
              {', '}
              <When at={step.at} now={now} timeZone={timeZone} />
              {toolReplaced.has(i) && (
                <>
                  {' '}
                  <StatusChip tone="caution">{toolReplacedLabel}</StatusChip>
                </>
              )}
              {personChanged.has(i) && (
                <>
                  {' '}
                  <StatusChip tone="neutral">{personChangedLabel}</StatusChip>
                </>
              )}
              {i === staleCheck && (
                <>
                  {' '}
                  <StatusChip tone="caution">{staleCheckLabel}</StatusChip>
                </>
              )}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
