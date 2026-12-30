import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react'
import { cn } from '../ground/cn.js'
import { formatCount } from '../ground/count.js'
import { SteadyText } from '../ground/SteadyText.js'
import type { Tone } from '../ground/tone.js'
import { CheckIcon } from '../glyphs/icons/CheckIcon.js'
import { Swap } from '../motion/Swap.js'
import { Button } from './Button.js'
import {
  ChoiceGroup,
  choiceColumn,
  optionLabel,
  type ChoiceControl,
  type ChoiceProps,
  type ManyChoiceProps,
  type OneChoiceProps,
} from './ChoiceGroup.js'
import { useHydrated } from './form.js'

type OneOf<V extends string> = OneChoiceProps<V> & {
  /** Called once with the chosen value when the choice is settled: a click,
   *  Space or Enter, or focus leaving the group after the choice changed;
   *  never while arrow keys move it. `onChange` still reports each change. */
  onCommit?: (value: NoInfer<V>) => void
}
type ManyOf<V extends string> = ManyChoiceProps<V> & { onCommit?: never }

type CardOption = { description: ReactNode; tone?: Tone }

type Looks<V extends string> =
  | ({
      /** A column of radios or checkboxes, the default. */
      look?: 'list'
      /** Past this many options, 7 by default, the rest fold behind
       *  "Show N more" once hydrated; the server renders them all. */
      visible?: number
    } & ChoiceProps<V, { description?: ReactNode }> &
      (OneOf<V> | ManyOf<V>))
  | ({
      /** A row of 2 to 4 short options, equal widths under one thumb. */
      look: 'segments'
      visible?: undefined
    } & ChoiceProps<V> &
      OneOf<V>)
  | ({
      /** Cards that each carry a sentence and a tone. */
      look: 'cards'
      visible?: undefined
    } & ChoiceProps<V, CardOption> &
      (OneOf<V> | ManyOf<V>))
  | ({
      /** Separate pills, any number on: always many. */
      look: 'pills'
      visible?: undefined
    } & ChoiceProps<V> &
      Omit<ManyOf<V>, 'multiple'> & { multiple?: true })

const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

/** The settle logic of a one-of look over `body`: arrow keys move without
 *  committing; a click, Space, Enter or focus leaving commits. */
function useCommit<V extends string>(
  body: RefObject<HTMLDivElement | null>,
  onChange?: (value: V) => void,
  onCommit?: (value: V) => void,
) {
  // The choice not yet committed: set by a change, cleared by a commit.
  const unsettled = useRef<{ value: V } | null>(null)
  // Arrow keys down, and a press inside: a change under the first is movement,
  // and focus moving under the second has not left.
  const arrowing = useRef(false)
  const pressing = useRef(false)
  const commit = () => {
    const pending = unsettled.current
    unsettled.current = null
    if (pending) onCommit?.(pending.value)
  }
  return {
    onChange: (value: V) => {
      unsettled.current = { value }
      onChange?.(value)
      if (!arrowing.current) commit()
    },
    events: {
      onKeyDown: (event: KeyboardEvent) => {
        if (ARROWS.has(event.key)) arrowing.current = true
        else if (event.key === ' ' || event.key === 'Enter') commit()
      },
      onKeyUp: () => {
        arrowing.current = false
      },
      onBlur: (event: FocusEvent<HTMLElement>) => {
        // An arrow key moves focus to the next option before it checks it:
        // focus moving inside the group is not leaving it.
        if (event.currentTarget.contains(event.relatedTarget)) return
        arrowing.current = false
        if (!pressing.current) commit()
      },
      onPointerDown: () => {
        pressing.current = true
        // Wherever it ends, even outside the group.
        const release = () => {
          pressing.current = false
          document.removeEventListener('pointerup', release, true)
          document.removeEventListener('pointercancel', release, true)
          // After the press's click: a press on a gap, a disabled option or
          // the chosen one can leave focus outside, and the blur it skipped
          // was the group's leaving.
          setTimeout(() => {
            if (!body.current?.contains(document.activeElement)) commit()
          })
        }
        document.addEventListener('pointerup', release, true)
        document.addEventListener('pointercancel', release, true)
      },
    },
  }
}

/** Picks among `options`, one or with `multiple` any number, as native radios
 *  or checkboxes in a fieldset under `label`, so every look submits
 *  `name=value`, a one-of look moves by arrow keys and a many-of look by Tab
 *  and Space. It is its own field: `hint` under the label, `error` under the
 *  options, and native `required`. `look` draws it: `list` (the default),
 *  `segments` for 2 to 4 short options in a row, `cards` for options that
 *  each need a sentence and carry a `tone`, or `pills`, always many. An
 *  option's `count` follows its label. `ref` is the first input, which a
 *  form library focuses on an error. */
export function Choice<V extends string>(
  props: Looks<V> & { ref?: Ref<HTMLInputElement> },
) {
  const { look = 'list', options, ref, visible = 7 } = props
  const many = props.look === 'pills' || props.multiple === true
  const body = useRef<HTMLDivElement>(null)
  const settle = useCommit<V>(
    body,
    many ? undefined : (props.onChange as (value: V) => void),
    props.onCommit as ((value: V) => void) | undefined,
  )

  const count = look === 'segments' ? options.length : 0
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' && count > 4)
      console.warn(
        `Choice: segments hold 2 to 4 short options, not ${count}; use a list.`,
      )
  }, [count])

  // A long list renders whole on the server and folds once hydrated, showing
  // its first `visible`, the value and each option checked when it last
  // folded, so nothing leaves from under a press.
  const hydrated = useHydrated()
  const [kept, setKept] = useState(
    () =>
      new Set<string>(
        [props.defaultValue ?? []].flat().filter((v): v is V => v != null),
      ),
  )
  const values = new Set<string>(
    [props.value ?? []].flat().filter((v): v is V => v != null),
  )
  // Checked before hydration, uncontrolled: read from the page as it folds.
  useEffect(() => {
    const checked = Array.from(
      body.current?.querySelectorAll<HTMLInputElement>('input:checked') ?? [],
      (input) => input.value,
    )
    if (checked.length) setKept((was) => new Set([...was, ...checked]))
  }, [])
  const [open, setOpen] = useState(false)
  const folds = hydrated && look === 'list' && options.length > visible
  const hidden = (i: number) =>
    folds &&
    !open &&
    i >= visible &&
    !kept.has(options[i]!.value) &&
    !values.has(options[i]!.value)
  const more = options.filter((_, i) => hidden(i)).length
  const revealed = useRef<number | null>(null)
  useEffect(() => {
    if (revealed.current === null) return
    const inputs = body.current?.querySelectorAll<HTMLInputElement>('input')
    inputs?.[revealed.current]?.focus()
    revealed.current = null
  }, [open])
  const toggle = () => {
    if (open)
      setKept(
        new Set(
          Array.from(
            body.current?.querySelectorAll<HTMLInputElement>('input:checked') ??
              [],
            (input) => input.value,
          ),
        ),
      )
    else revealed.current = options.findIndex((_, i) => hidden(i))
    setOpen(!open)
  }

  const layout = (
    control: ChoiceControl<V>,
    id: (index: number, part: 'label' | 'description') => string,
  ) => {
    switch (props.look) {
      case 'segments':
        return (
          <div
            className="mc-segments"
            style={{ '--mc-count': options.length } as CSSProperties}
          >
            {options.map((o, i) => (
              <label key={o.value} className="mc-segment">
                {control(o, i, { className: 'mc-segment-input' })}
                <SteadyText>{o.label}</SteadyText>
                {o.count !== undefined && (
                  <span className="mc-choice-count mc-numeric">
                    {formatCount(o.count)}
                  </span>
                )}
              </label>
            ))}
            <span aria-hidden="true" className="mc-segments-thumb" />
          </div>
        )
      case 'cards':
        return (
          <div className="mc-choice-cards-grid">
            {props.options.map((o, i) => (
              <label
                key={o.value}
                className={cn(
                  'mc-choice-card',
                  `mc-choice-card-${o.tone ?? 'neutral'}`,
                )}
              >
                {control(o, i, { className: 'mc-choice-input' })}
                <span id={id(i, 'label')} className="mc-choice-card-label">
                  {optionLabel(o)}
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
      case 'pills':
        return (
          <div className="mc-pills">
            {options.map((o, i) => (
              <label key={o.value} className="mc-pill">
                {control(o, i, { className: 'mc-pill-input' })}
                <CheckIcon className="mc-pill-check" />
                <span>{optionLabel(o)}</span>
              </label>
            ))}
          </div>
        )
      default:
        return (
          <>
            {choiceColumn(props.options, control, id, hidden)}
            {folds && (more > 0 || open) && (
              <Button
                variant="text"
                size="compact"
                className="mc-choice-more"
                aria-expanded={open}
                onClick={toggle}
              >
                <Swap value={open ? 'fewer' : 'more'}>
                  {open ? 'Show fewer' : `Show ${more} more`}
                </Swap>
              </Button>
            )}
          </>
        )
    }
  }

  const group = {
    label: props.label,
    name: props.name,
    disabled: props.disabled,
    hint: props.hint,
    error: props.error,
    required: props.required,
    'aria-describedby': props['aria-describedby'],
    className: cn('mc-choice-group', `mc-choice-${look}`, props.className),
    first: ref,
  }
  const children = (
    control: ChoiceControl<V>,
    id: (index: number, part: 'label' | 'description') => string,
  ) => (
    <div
      ref={body}
      className="mc-choice-body"
      {...(many ? undefined : settle.events)}
    >
      {layout(control, id)}
    </div>
  )
  return many ? (
    <ChoiceGroup<V>
      {...group}
      multiple
      value={props.value as readonly V[] | undefined}
      defaultValue={props.defaultValue as readonly V[] | undefined}
      onChange={props.onChange as ((value: V[]) => void) | undefined}
    >
      {children}
    </ChoiceGroup>
  ) : (
    <ChoiceGroup<V>
      {...group}
      value={props.value as V | null | undefined}
      defaultValue={props.defaultValue as V | undefined}
      onChange={settle.onChange}
    >
      {children}
    </ChoiceGroup>
  )
}
