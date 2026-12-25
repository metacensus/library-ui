import { cloneElement, type HTMLAttributes, type ReactElement } from 'react'
import {
  Focusable,
  Tooltip as AriaTooltip,
  TooltipTrigger,
} from 'react-aria-components/Tooltip'
import { OFFSET, usePanel } from './panel.js'

type TooltipProps = {
  label: string
  /** The keys that press the control, as `aria-keyshortcuts` writes them,
   *  "Control+K": drawn after the name, and set on the trigger. */
  shortcut?: string
  /** One focusable element showing only an icon. */
  children: ReactElement
}

/** Names an icon-only control by `label`, and shows the name above it 500 ms
 *  after the pointer rests on it and at once on keyboard focus, growing from
 *  it; moving along a row of them, each next one shows at once. The name is
 *  heard once, from `aria-label`: the trigger is described by nothing, and the
 *  words shown are hidden from assistive technology. Inside a modal dialog it
 *  paints above it. */
export function Tooltip({ label, shortcut, children }: TooltipProps) {
  const child = children as ReactElement<HTMLAttributes<Element>, string>
  const { layer, portal } = usePanel()
  return (
    <TooltipTrigger delay={500}>
      <Focusable>
        {
          cloneElement(child, {
            'aria-label': label,
            'aria-describedby': '',
            ...(shortcut && { 'aria-keyshortcuts': shortcut }),
          }) as typeof child
        }
      </Focusable>
      <AriaTooltip
        {...portal}
        className="mc-tooltip mc-grow"
        offset={OFFSET}
        render={(props) => <div {...props} aria-hidden="true" />}
      >
        {label}
        {shortcut && <kbd className="mc-tooltip-shortcut">{shortcut}</kbd>}
      </AriaTooltip>
      {layer}
    </TooltipTrigger>
  )
}
