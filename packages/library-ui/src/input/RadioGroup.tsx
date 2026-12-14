import type { ReactNode } from 'react'
import { cn } from '../ground/cn.js'
import {
  ChoiceGroup,
  choiceColumn,
  type ChoiceProps,
  type OneChoiceProps,
} from './choice.js'

/** A column of radios, each with a description if it needs one; a description
 *  is phrasing content, since it sits in the option's label. */
export function RadioGroup<V extends string>({
  options,
  className,
  ...props
}: ChoiceProps<V, { description?: ReactNode }> & OneChoiceProps<V>) {
  return (
    <ChoiceGroup<V> {...props} className={cn('mc-radio-group', className)}>
      {(radio, id) => choiceColumn(options, radio, id)}
    </ChoiceGroup>
  )
}
