import type { CSSProperties, HTMLAttributes, ReactNode } from 'react'
import { cn } from '../ground/cn.js'
import { CheckIcon } from '../glyphs/icons/CheckIcon.js'
import { Odometer } from '../motion/Odometer.js'
import { Swap } from '../motion/Swap.js'

type StepperProps = Omit<
  HTMLAttributes<HTMLDivElement>,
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
  /** The caption under the bar while a step is under way, from the step's
   *  name, its number and the count, each number rolling as it changes. */
  stepCaption?: (step: string, n: ReactNode, count: ReactNode) => ReactNode
  /** The caption once every step is done. */
  doneCaption?: (count: ReactNode) => ReactNode
}

/** One bar cut into chevrons that shows where a record is in an ordered
 *  process, and under it a caption, "Voting · step 3 of 5". A step done
 *  blurs its number into a check; once every step is done the fills turn
 *  positive one after another. It counts only steps done. Never clicked: a
 *  step that acts is a Button. */
export function Stepper({
  label,
  steps,
  current,
  doneLabel = 'done',
  currentLabel = 'current',
  todoLabel = 'to do',
  stepCaption = (step, n, count) => (
    <>
      {step} · step {n} of {count}
    </>
  ),
  doneCaption = (count) => <>All {count} steps done</>,
  className,
  ...props
}: StepperProps) {
  if (!(Number.isInteger(current) && current >= 0 && current <= steps.length))
    throw new RangeError(
      `Stepper current ${current} is not a whole number from 0 to ${steps.length}`,
    )
  const complete = current === steps.length
  const count = <Odometer value={steps.length} />
  return (
    <div
      className={cn('mc-stepper', className)}
      data-complete={complete || undefined}
      {...props}
    >
      <ol role="list" aria-label={label} className="mc-stepper-bar">
        {steps.map((step, i) => {
          const state =
            i < current ? 'done' : i === current ? 'current' : 'todo'
          return (
            <li
              key={i}
              className={`mc-stepper-step mc-stepper-${state}`}
              style={{ '--mc-i': i } as CSSProperties}
              aria-current={state === 'current' ? 'step' : undefined}
            >
              <span className="mc-stepper-mark" aria-hidden="true">
                <Swap
                  value={state === 'done' ? 'done' : 'number'}
                  effect="blur"
                >
                  {state === 'done' ? <CheckIcon /> : i + 1}
                </Swap>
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
      <p className="mc-stepper-caption mc-type-caption">
        {complete
          ? doneCaption(count)
          : stepCaption(
              steps[current]!,
              <Odometer value={current + 1} />,
              count,
            )}
      </p>
    </div>
  )
}
