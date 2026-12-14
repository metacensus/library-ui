import type { ReactNode } from 'react'
import { cn } from '../ground/cn.js'
import {
  ChoiceGroup,
  choiceColumn,
  type ChoiceProps,
  type ManyChoiceProps,
} from './choice.js'

/** A column of checkboxes under one label, any number checked, each with a
 *  description if it needs one; a description is phrasing content, since it
 *  sits in the option's label. `value` is controlled, `[]` checking none;
 *  `onChange` reports the checked values in the options' order. A form
 *  submits `name=value` for each checked box. */
export function CheckboxGroup<V extends string>({
  options,
  className,
  ...props
}: ChoiceProps<V, { description?: ReactNode }> &
  Omit<ManyChoiceProps<V>, 'multiple'>) {
  return (
    <ChoiceGroup<V>
      {...props}
      multiple
      className={cn('mc-checkbox-group', className)}
    >
      {(box, id) => choiceColumn(options, box, id)}
    </ChoiceGroup>
  )
}
