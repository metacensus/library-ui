import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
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

/** A fieldset of native radios under `label`, sharing one name. `children`
 *  lays the options out, placing the input `radio` makes for each. Internal. */
export function ChoiceGroup<V extends string>({
  label,
  name,
  disabled,
  className,
  value,
  defaultValue,
  onChange,
  children,
  ...props
}: Omit<ChoiceProps<V>, 'options'> &
  OneChoiceProps<V> & {
    children: (
      radio: (
        option: ChoiceOption<V>,
        input?: InputHTMLAttributes<HTMLInputElement>,
      ) => ReactNode,
    ) => ReactNode
  }) {
  const generated = useId()
  const control = useControl(props)
  return (
    <fieldset
      className={className}
      disabled={disabled}
      aria-describedby={control['aria-describedby']}
    >
      <legend className="mc-label">{label}</legend>
      {children((option, input) => (
        <input
          {...input}
          aria-invalid={control['aria-invalid']}
          type="radio"
          name={name ?? generated}
          value={option.value}
          disabled={option.disabled}
          checked={value === undefined ? undefined : value === option.value}
          defaultChecked={
            defaultValue === undefined
              ? undefined
              : defaultValue === option.value
          }
          onChange={() => onChange?.(option.value)}
        />
      ))}
    </fieldset>
  )
}
