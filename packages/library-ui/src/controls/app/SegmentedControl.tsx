import type { ReactNode } from 'react'
import { Label, Radio, RadioGroup } from 'react-aria-components/RadioGroup'
import { cn } from '../../foundations/cn.js'
import { SteadyText } from '../../foundations/SteadyText.js'

type SegmentedControlProps<V extends string> = {
  label: ReactNode
  options: { value: V; label: ReactNode }[]
  value?: V
  defaultValue?: V
  onChange?: (value: V) => void
  name?: string
  className?: string
}

/** One of a few short options, picked in place from a row; controlled with
 *  `value`, else not. */
export function SegmentedControl<V extends string>({
  label,
  options,
  value,
  defaultValue,
  onChange,
  name,
  className,
}: SegmentedControlProps<V>) {
  return (
    <RadioGroup
      className={cn('mc-segmented', className)}
      orientation="horizontal"
      value={value}
      defaultValue={defaultValue}
      onChange={(v) => onChange?.(v as V)}
      name={name}
      // Native validation sets title="" on each input.
      validationBehavior="aria"
    >
      <Label className="mc-label">{label}</Label>
      <div className="mc-segments">
        {options.map((o) => (
          <Radio key={o.value} value={o.value} className="mc-segment">
            {typeof o.label === 'string' ? (
              <SteadyText>{o.label}</SteadyText>
            ) : (
              o.label
            )}
          </Radio>
        ))}
      </div>
    </RadioGroup>
  )
}
