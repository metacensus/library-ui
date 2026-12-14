import {
  useId,
  useRef,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
} from 'react'
import { useControl } from './form.js'

type ChoiceOption<V extends string> = {
  value: V
  label: string
  disabled?: boolean
}

/** The Choice family's shared props; `O` is what an element adds to an option. */
export type ChoiceProps<V extends string, O = object> = {
  label: ReactNode
  options: readonly (ChoiceOption<V> & O)[]
  name?: string
  disabled?: boolean
  'aria-describedby'?: string
  className?: string
}

/** One option picked: controlled with `value`, `null` checking none, else
 *  not. The options alone set `V`. */
export type OneChoiceProps<V extends string> = {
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

type ChoiceControl<V extends string> = (
  option: ChoiceOption<V> & { description?: ReactNode },
  index: number,
  input?: InputHTMLAttributes<HTMLInputElement>,
) => ReactNode

/** A fieldset of native radios, or with `multiple` checkboxes, under `label`,
 *  sharing one name. `children` lays the options out, placing the input
 *  `control` makes for each; an option with a `description` has its control
 *  named by the element given `id(i, 'label')` and described by the one given
 *  `id(i, 'description')`; `first` is the first option's input. Internal. */
export function ChoiceGroup<V extends string>({
  label,
  name,
  disabled,
  className,
  first,
  children,
  ...props
}: Omit<ChoiceProps<V>, 'options'> &
  ((OneChoiceProps<V> & { multiple?: false }) | ManyChoiceProps<V>) & {
    first?: Ref<HTMLInputElement>
    children: (
      control: ChoiceControl<V>,
      id: (index: number, part: OptionPart) => string,
    ) => ReactNode
  }) {
  const generated = useId()
  const fieldset = useRef<HTMLFieldSetElement>(null)
  // The index, not the value, names the ids: a value may hold a space.
  const id = (index: number, part: OptionPart) =>
    `${generated}-${index}-${part}`
  const control = useControl(props)
  return (
    <fieldset
      ref={fieldset}
      className={className}
      disabled={disabled}
      aria-describedby={control['aria-describedby']}
    >
      <legend className="mc-label">{label}</legend>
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
                  checked: props.value?.includes(option.value),
                  defaultChecked: props.defaultValue?.includes(option.value),
                  // During the event the DOM holds the previous choice with
                  // this card toggled, controlled or not, in the options' order.
                  onChange: () =>
                    props.onChange?.(
                      Array.from(
                        fieldset.current!.querySelectorAll<HTMLInputElement>(
                          'input:checked',
                        ),
                        (checked) => checked.value as V,
                      ),
                    ),
                }
              : {
                  type: 'radio',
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
    </fieldset>
  )
}

/** The rows of a column of native inputs, as `RadioGroup` and `CheckboxGroup`
 *  lay them out inside a `ChoiceGroup`: each a `label` holding its input,
 *  its label and, if it has one, its description, which is phrasing content.
 *  Internal. */
export function choiceColumn<V extends string>(
  options: readonly (ChoiceOption<V> & { description?: ReactNode })[],
  control: ChoiceControl<V>,
  id: (index: number, part: OptionPart) => string,
) {
  return options.map((o, i) => (
    <label key={o.value} className="mc-choice">
      {control(o, i, { className: 'mc-choice-input' })}
      <span>
        {o.description != null ? (
          <>
            <span id={id(i, 'label')}>{o.label}</span>
            <span id={id(i, 'description')} className="mc-choice-description">
              {o.description}
            </span>
          </>
        ) : (
          o.label
        )}
      </span>
    </label>
  ))
}
