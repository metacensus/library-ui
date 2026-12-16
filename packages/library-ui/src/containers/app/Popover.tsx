import type { ReactNode } from 'react'
import {
  Dialog,
  DialogTrigger,
  Popover as AriaPopover,
} from 'react-aria-components/Popover'
import { panel } from '../../input/app/panel.js'
import { triggerButton, type TriggerProps } from './Menu.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import { useLayer } from '../../ground/app/layer.js'
import { useOverlayState } from '../../ground/app/overlay.js'

/** Any content in a dialog opened from a trigger, which names it. */
export function Popover({
  children,
  ...trigger
}: TriggerProps & { children: ReactNode }) {
  usePressableStyle()
  const { locate, raise, portal, layer } = useLayer()
  const overlay = useOverlayState('popover')
  return (
    <DialogTrigger {...overlay}>
      {triggerButton(trigger, locate, 'dialog')}
      {layer}
      <AriaPopover
        ref={raise}
        {...panel({ ...trigger, surface: true })}
        UNSTABLE_portalContainer={portal}
      >
        <Dialog>{children}</Dialog>
      </AriaPopover>
    </DialogTrigger>
  )
}
