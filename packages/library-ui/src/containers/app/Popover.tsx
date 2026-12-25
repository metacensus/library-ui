import type { ReactNode } from 'react'
import {
  Dialog,
  DialogTrigger,
  Popover as AriaPopover,
} from 'react-aria-components/Popover'
import { panel, usePanel } from '../../input/app/panel.js'
import { triggerButton, type TriggerProps } from './Menu.js'

/** Any content in a dialog opened from a trigger, which names it, growing
 *  from it; inside a modal dialog it paints above it. */
export function Popover({
  children,
  ...trigger
}: TriggerProps & { children: ReactNode }) {
  const { layer, portal } = usePanel()
  return (
    <DialogTrigger>
      {triggerButton(trigger, 'dialog')}
      <AriaPopover {...portal} {...panel(trigger)}>
        <Dialog>{children}</Dialog>
      </AriaPopover>
      {layer}
    </DialogTrigger>
  )
}
