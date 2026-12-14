import { cloneElement, type HTMLAttributes, type ReactElement } from 'react'
import {
  Focusable,
  Tooltip as AriaTooltip,
  TooltipTrigger,
} from 'react-aria-components/Tooltip'
import { usePressableStyle } from '../../ground/app/pressable.js'

type TooltipProps = {
  label: string
  /** One focusable element showing only an icon. */
  children: ReactElement
}

/** Names an icon-only control by `label`, and shows the name above it 500 ms
 *  after the pointer rests on it and at once on keyboard focus. The name is
 *  heard once, from `aria-label`: the trigger is described by nothing, and the
 *  words shown are hidden from assistive technology. */
export function Tooltip({ label, children }: TooltipProps) {
  usePressableStyle()
  const child = children as ReactElement<HTMLAttributes<Element>, string>
  return (
    <TooltipTrigger delay={500}>
      <Focusable>
        {
          cloneElement(child, {
            'aria-label': label,
            'aria-describedby': '',
          }) as typeof child
        }
      </Focusable>
      <AriaTooltip
        className="mc-tooltip"
        offset={6}
        render={(props) => <div {...props} aria-hidden="true" />}
      >
        {label}
      </AriaTooltip>
    </TooltipTrigger>
  )
}
