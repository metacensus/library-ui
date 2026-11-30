import type { ReactNode } from 'react'
import {
  Dialog,
  DialogTrigger,
  Popover as AriaPopover,
} from 'react-aria-components/Popover'
import { panel, triggerButton, type TriggerProps } from './Menu.js'

/** Any content in a dialog opened from a trigger, which names it unless the
 *  content carries a heading of its own. */
export function Popover({
  children,
  ...trigger
}: TriggerProps & { children: ReactNode }) {
  return (
    <DialogTrigger>
      {triggerButton(trigger, 'dialog')}
      <AriaPopover {...panel(trigger)}>
        <Dialog>{children}</Dialog>
      </AriaPopover>
    </DialogTrigger>
  )
}
