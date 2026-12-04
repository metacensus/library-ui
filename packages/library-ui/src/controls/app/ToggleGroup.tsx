import { Fragment, useState } from 'react'
import { cn } from '../../foundations/cn.js'
import { CheckIcon } from '../../foundations/icons/CheckIcon.js'
import { SteadyText } from '../../foundations/SteadyText.js'
import type { ChoiceProps } from '../choice.js'
import { useControl } from '../form.js'

/** Any number of options, each switched on or off by its own pill. Controlled
 *  with `value`, else not; `onChange` reports the pressed values in the
 *  options' order. With `name`, a form submits `name=value` for each pressed
 *  option. */
export function ToggleGroup<V extends string>({
  label,
  options,
  name,
  disabled,
  className,
  value,
  defaultValue = [],
  onChange,
  ...props
}: ChoiceProps<V> & {
  value?: readonly NoInfer<V>[]
  defaultValue?: readonly NoInfer<V>[]
  onChange?: (value: NoInfer<V>[]) => void
}) {
  const [own, setOwn] = useState(defaultValue)
  const pressed = value ?? own
  const toggle = (option: V) => {
    const next = options
      .map((o) => o.value)
      .filter((v) =>
        v === option ? !pressed.includes(v) : pressed.includes(v),
      )
    if (value === undefined) setOwn(next)
    onChange?.(next)
  }
  return (
    <fieldset
      className={cn('mc-toggles', className)}
      disabled={disabled}
      aria-describedby={useControl(props)['aria-describedby']}
    >
      <legend className="mc-label">{label}</legend>
      <div className="mc-toggle-row">
        {options.map((o) => {
          const on = pressed.includes(o.value)
          return (
            <Fragment key={o.value}>
              <button
                type="button"
                className="mc-toggle"
                aria-pressed={on}
                disabled={o.disabled}
                onClick={() => toggle(o.value)}
              >
                <CheckIcon className="mc-toggle-check" />
                <SteadyText>{o.label}</SteadyText>
              </button>
              {name !== undefined && on && (
                <input
                  type="hidden"
                  name={name}
                  value={o.value}
                  disabled={o.disabled}
                />
              )}
            </Fragment>
          )
        })}
      </div>
    </fieldset>
  )
}
