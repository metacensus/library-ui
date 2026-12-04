import type { ReactNode } from 'react'
import { cn } from '../foundations/cn.js'
import { ChoiceGroup, type ChoiceProps, type OneChoiceProps } from './choice.js'

/** A column of radios, each with a description if it needs one; a description
 *  is phrasing content, since it sits in the option's label. */
export function RadioGroup<V extends string>({
  options,
  className,
  ...props
}: ChoiceProps<V, { description?: ReactNode }> & OneChoiceProps<V>) {
  return (
    <ChoiceGroup<V> {...props} className={cn('mc-radio-group', className)}>
      {(radio, id) =>
        options.map((o, i) => (
          <label key={o.value} className="mc-choice">
            {radio(o, i, { className: 'mc-choice-input' })}
            <span>
              {o.description != null ? (
                <>
                  <span id={id(i, 'label')}>{o.label}</span>
                  <span
                    id={id(i, 'description')}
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
        ))
      }
    </ChoiceGroup>
  )
}
