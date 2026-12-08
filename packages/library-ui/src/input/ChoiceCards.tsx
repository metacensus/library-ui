import {
  useRef,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { cn } from '../ground/cn.js'
import type { Tone } from '../ground/tone.js'
import {
  ChoiceGroup,
  type ChoiceProps,
  type ManyChoiceProps,
  type OneChoiceProps,
} from './choice.js'

type ChoiceCardsProps<V extends string> = ChoiceProps<
  V,
  { description: ReactNode; tone?: Tone }
> &
  (
    | (OneChoiceProps<V> & {
        multiple?: false
        /** Called once with the chosen value when the choice is settled: a
         *  click, Space or Enter, or focus leaving the group after the choice
         *  changed; never while arrow keys move it. `onChange` still reports
         *  each change. */
        onCommit?: (value: NoInfer<V>) => void
      })
    | (ManyChoiceProps<V> & { onCommit?: never })
  )

const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

/** One of a few options that each need a sentence, as cards that carry their
 *  tone. Native radios, so an arrow key moves and checks, or with `multiple`
 *  native checkboxes, each a Tab stop that Space toggles; a card is named by
 *  its label and described by its sentence. */
export function ChoiceCards<V extends string>({
  options,
  className,
  ...props
}: ChoiceCardsProps<V>) {
  // The choice not yet committed: set by a change, cleared by a commit.
  const unsettled = useRef<{ value: V } | null>(null)
  // Arrow keys down, and a press inside: a change under the first is movement,
  // and focus moving under the second has not left.
  const arrowing = useRef(false)
  const pressing = useRef(false)

  const onChange = props.multiple ? undefined : props.onChange
  const onCommit = props.multiple ? undefined : props.onCommit
  const commit = () => {
    const pending = unsettled.current
    unsettled.current = null
    if (pending) onCommit?.(pending.value)
  }
  const change = (value: V) => {
    unsettled.current = { value }
    onChange?.(value)
    if (!arrowing.current) commit()
  }
  const keyDown = (event: KeyboardEvent) => {
    if (ARROWS.has(event.key)) arrowing.current = true
    else if (event.key === ' ' || event.key === 'Enter') commit()
  }
  const body = useRef<HTMLDivElement>(null)
  const press = () => {
    pressing.current = true
    // Wherever it ends, even outside the group.
    const release = () => {
      pressing.current = false
      document.removeEventListener('pointerup', release, true)
      document.removeEventListener('pointercancel', release, true)
      // After the press's click: a press on a gap, a disabled card or the
      // chosen card can leave focus outside, and the blur it skipped was the
      // group's leaving.
      setTimeout(() => {
        if (!body.current?.contains(document.activeElement)) commit()
      })
    }
    document.addEventListener('pointerup', release, true)
    document.addEventListener('pointercancel', release, true)
  }
  const blur = (event: FocusEvent<HTMLElement>) => {
    // An arrow key moves focus to the next card before it checks it: focus
    // moving inside the group is not leaving it.
    if (event.currentTarget.contains(event.relatedTarget)) return
    arrowing.current = false
    if (!pressing.current) commit()
  }

  const cards = (
    control: Parameters<Parameters<typeof ChoiceGroup<V>>[0]['children']>[0],
    id: (index: number, part: 'label' | 'description') => string,
  ) => (
    <div className="mc-choice-cards-grid">
      {options.map((o, i) => (
        <label
          key={o.value}
          className={cn(
            'mc-choice-card',
            `mc-choice-card-${o.tone ?? 'neutral'}`,
          )}
        >
          {control(o, i, { className: 'mc-choice-input' })}
          <span id={id(i, 'label')} className="mc-choice-card-label">
            {o.label}
          </span>
          <span
            id={id(i, 'description')}
            className="mc-choice-card-description"
          >
            {o.description}
          </span>
        </label>
      ))}
    </div>
  )

  if (props.multiple)
    return (
      <ChoiceGroup<V> {...props} className={cn('mc-choice-cards', className)}>
        {(control, id) => (
          <div className="mc-choice-cards-body">{cards(control, id)}</div>
        )}
      </ChoiceGroup>
    )
  return (
    <ChoiceGroup<V>
      {...props}
      onChange={change}
      className={cn('mc-choice-cards', className)}
    >
      {(control, id) => (
        <div
          ref={body}
          className="mc-choice-cards-body"
          onKeyDown={keyDown}
          onKeyUp={() => (arrowing.current = false)}
          onBlur={blur}
          onPointerDown={press}
        >
          {cards(control, id)}
        </div>
      )}
    </ChoiceGroup>
  )
}
