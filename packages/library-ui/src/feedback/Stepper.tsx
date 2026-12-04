import type { HTMLAttributes } from 'react'
import { cn } from '../foundations/cn.js'
import { CheckIcon } from '../foundations/icons/CheckIcon.js'

type StepperProps = Omit<
  HTMLAttributes<HTMLOListElement>,
  'children' | 'aria-label'
> & {
  /** Names the list: "Task 4's progress". */
  label: string
  steps: string[]
  /** The step under way, 0 to `steps.length`; `steps.length` marks every step done. */
  current: number
  doneLabel?: string
  currentLabel?: string
  todoLabel?: string
}

/** One bar cut into chevrons that shows where a record is in an ordered
 *  process. Never clicked: a step that acts is a Button. */
export function Stepper({
  label,
  steps,
  current,
  doneLabel = 'done',
  currentLabel = 'current',
  todoLabel = 'to do',
  className,
  ...props
}: StepperProps) {
  if (!(Number.isInteger(current) && current >= 0 && current <= steps.length))
    throw new RangeError(
      `Stepper current ${current} is not a whole number from 0 to ${steps.length}`,
    )
  return (
    <ol
      role="list"
      aria-label={label}
      className={cn('mc-stepper', className)}
      {...props}
    >
      {steps.map((step, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'todo'
        return (
          <li
            key={i}
            className={`mc-stepper-step mc-stepper-${state}`}
            aria-current={state === 'current' ? 'step' : undefined}
          >
            <span className="mc-stepper-mark" aria-hidden="true">
              {state === 'done' ? <CheckIcon /> : i + 1}
            </span>
            <span className="mc-stepper-state">
              {
                { done: doneLabel, current: currentLabel, todo: todoLabel }[
                  state
                ]
              }
              {': '}
            </span>
            <span className="mc-stepper-label">{step}</span>
          </li>
        )
      })}
    </ol>
  )
}
