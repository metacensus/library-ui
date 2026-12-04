import { useId, type ReactNode } from 'react'
import { cn } from '../foundations/cn.js'
import { ChoiceGroup, type ChoiceProps, type OneChoiceProps } from './choice.js'

/** A column of radios, each with a description if it needs one; a description
 *  is phrasing content, since it sits in the option's label. */
export function RadioGroup<V extends string>({
  options,
  className,
  ...props
}: ChoiceProps<V, { description?: ReactNode }> & OneChoiceProps<V>) {
  const id = useId()
  return (
    <ChoiceGroup<V> {...props} className={cn('mc-radio-group', className)}>
      {(radio) =>
        options.map((o, i) => {
          // The index, not the value, names the ids: a value may hold a space.
          const ids = o.description != null && {
            label: `${id}-${i}-label`,
            description: `${id}-${i}-description`,
          }
          return (
            <label key={o.value} className="mc-choice">
              {radio(o, {
                className: 'mc-choice-input',
                'aria-labelledby': ids ? ids.label : undefined,
                'aria-describedby': ids ? ids.description : undefined,
              })}
              <span>
                {ids ? (
                  <>
                    <span id={ids.label}>{o.label}</span>
                    <span
                      id={ids.description}
                      className="mc-choice-description"
                    >
                      {o.description}
                    </span>
                  </>
                ) : (
                  o.label
                )}
              </span>
            </label>
          )
        })
      }
    </ChoiceGroup>
  )
}
