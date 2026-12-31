import {
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
} from 'react'
import { FieldError, useControl, useInField, useValidation } from './form.js'
import { formatCount } from '../ground/count.js'

export type ChoiceOption<V extends string> = {
  value: V
  label: string
  disabled?: boolean
  /** A number after the label, in tabular numerals: "Voting 3". */
  count?: number
}

/** The props every look shares; `O` is what a look adds to an option. */
export type ChoiceProps<V extends string, O = object> = {
  label: ReactNode
  options: readonly (ChoiceOption<V> & O)[]
  name?: string
  disabled?: boolean
  /** Under the label, describing the group; it stays while the error shows. */
  hint?: ReactNode
  /** Shown under the options; it wins over the native check. Inside a
   *  Field, the Field's error shows instead. */
  error?: ReactNode
  /** One must be chosen; with `multiple`, at least one. */
  required?: boolean
  'aria-describedby'?: string
  className?: string
}

/** One option picked: controlled with `value`, `null` checking none, else
 *  not. The options alone set `V`. */
export type OneChoiceProps<V extends string> = {
  multiple?: false
  value?: NoInfer<V> | null
  defaultValue?: NoInfer<V>
  onChange?: (value: NoInfer<V>) => void
}

/** Any number picked, as checkboxes: controlled with `value`, `[]` checking
 *  none, else not; `onChange` reports the checked values in the options' order. */
export type ManyChoiceProps<V extends string> = {
  multiple: true
  value?: readonly NoInfer<V>[]
  defaultValue?: readonly NoInfer<V>[]
  onChange?: (value: NoInfer<V>[]) => void
}

/** The ids that tie an option's label and description to its control. */
type OptionPart = 'label' | 'description'

export type ChoiceControl<V extends string> = (
  option: ChoiceOption<V> & { description?: ReactNode },
  index: number,
  input?: InputHTMLAttributes<HTMLInputElement>,
) => ReactNode

/** A fieldset of native radios, or with `multiple` checkboxes, under `label`,
 *  sharing one name: its own field, with a hint under the legend, an error
 *  under the options, and its native `required` checked as a Field's is;
 *  inside a Field, the Field checks it and says its error.
 *  `children` lays the options out, placing the input `control` makes for
 *  each; an option with a `description` has its control named by the element
 *  given `id(i, 'label')` and described by the one given
 *  `id(i, 'description')`; `first` is the first option's input. Internal. */
export function ChoiceGroup<V extends string>({
  label,
  name,
  disabled,
  hint,
  error,
  required,
  className,
  first,
  children,
  ...props
}: Omit<ChoiceProps<V>, 'options'> &
  (OneChoiceProps<V> | ManyChoiceProps<V>) & {
    first?: Ref<HTMLInputElement>
    children: (
      control: ChoiceControl<V>,
      id: (index: number, part: OptionPart) => string,
    ) => ReactNode
  }) {
  const generated = useId()
  const fieldset = useRef<HTMLFieldSetElement>(null)
  // Inside a Field, the Field checks it and says its error, once.
  const inField = useInField()
  const checked = useValidation(fieldset, undefined, inField)
  // The index, not the value, names the ids: a value may hold a space.
  const id = (index: number, part: OptionPart) =>
    `${generated}-${index}-${part}`
  const shown = inField ? null : error || checked.error
  const control = useControl({
    'aria-describedby': props['aria-describedby'],
    'aria-invalid': shown ? true : undefined,
  })
  const hintId = hint ? `${generated}-hint` : undefined
  const errorId = shown ? `${generated}-error` : undefined
  // Many required: each box is required while none is checked.
  const [none, setNone] = useState(
    () => !(props.value ?? props.defaultValue)?.length,
  )
  const empty =
    props.multiple && props.value !== undefined ? !props.value.length : none
  return (
    <fieldset
      ref={fieldset}
      className={className}
      disabled={disabled}
      data-invalid={shown ? true : undefined}
      aria-describedby={
        [hintId, control['aria-describedby'], errorId]
          .filter(Boolean)
          .join(' ') || undefined
      }
      {...checked.events}
    >
      <legend className="mc-label mc-type-label">{label}</legend>
      {hint && (
        <p id={hintId} className="mc-field-description mc-type-caption">
          {hint}
        </p>
      )}
      {children(
        (option, index, input) => (
          <input
            {...input}
            ref={index === 0 ? first : undefined}
            aria-labelledby={
              option.description != null ? id(index, 'label') : undefined
            }
            aria-describedby={
              option.description != null ? id(index, 'description') : undefined
            }
            aria-invalid={control['aria-invalid']}
            name={name ?? generated}
            value={option.value}
            disabled={option.disabled}
            {...(props.multiple
              ? {
                  type: 'checkbox',
                  required: required && empty,
                  checked: props.value?.includes(option.value),
                  defaultChecked: props.defaultValue?.includes(option.value),
                  // During the event the DOM holds the previous choice with
                  // this box toggled, controlled or not, in the options' order.
                  onChange: () => {
                    const values = Array.from(
                      fieldset.current!.querySelectorAll<HTMLInputElement>(
                        'input:checked',
                      ),
                      (box) => box.value as V,
                    )
                    setNone(!values.length)
                    props.onChange?.(values)
                  },
                }
              : {
                  type: 'radio',
                  required,
                  checked:
                    props.value === undefined
                      ? undefined
                      : props.value === option.value,
                  defaultChecked:
                    props.defaultValue === undefined
                      ? undefined
                      : props.defaultValue === option.value,
                  onChange: () => props.onChange?.(option.value),
                })}
          />
        ),
        id,
      )}
      {shown && <FieldError id={errorId}>{shown}</FieldError>}
    </fieldset>
  )
}

/** An option's words: its label and, if it has one, its count. */
export const optionLabel = (option: ChoiceOption<string>) => (
  <>
    {option.label}
    {option.count !== undefined && (
      <>
        {' '}
        <span className="mc-choice-count mc-numeric">
          {formatCount(option.count)}
        </span>
      </>
    )}
  </>
)

/** The rows of a column of native inputs, inside a `ChoiceGroup`: each a
 *  `label` holding its input, its label and, if it has one, its description,
 *  which is phrasing content. `hidden` folds an option away. Internal. */
export function choiceColumn<V extends string>(
  options: readonly (ChoiceOption<V> & { description?: ReactNode })[],
  control: ChoiceControl<V>,
  id: (index: number, part: OptionPart) => string,
  hidden?: (index: number) => boolean,
) {
  return options.map((o, i) => (
    <label key={o.value} className="mc-choice" hidden={hidden?.(i)}>
      {control(o, i, { className: 'mc-choice-input' })}
      <span>
        {o.description != null ? (
          <>
            <span id={id(i, 'label')}>{optionLabel(o)}</span>
            <span id={id(i, 'description')} className="mc-choice-description">
              {o.description}
            </span>
          </>
        ) : (
          optionLabel(o)
        )}
      </span>
    </label>
  ))
}
