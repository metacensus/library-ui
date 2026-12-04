import { cn } from '../foundations/cn.js'
import { SteadyText } from '../foundations/SteadyText.js'
import { ChoiceGroup, type ChoiceProps, type OneChoiceProps } from './choice.js'

/** One of a few short options, picked in place from a row of native radios. */
export function SegmentedControl<V extends string>({
  options,
  className,
  ...props
}: ChoiceProps<V> & OneChoiceProps<V>) {
  return (
    <ChoiceGroup<V> {...props} className={cn('mc-segmented', className)}>
      {(radio) => (
        <div className="mc-segments">
          {options.map((o, i) => (
            <label key={o.value} className="mc-segment">
              {radio(o, i, { className: 'mc-segment-input' })}
              <SteadyText>{o.label}</SteadyText>
            </label>
          ))}
        </div>
      )}
    </ChoiceGroup>
  )
}
