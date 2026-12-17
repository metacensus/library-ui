import { useId, type ReactNode } from 'react'
import {
  Dialog as AriaDialog,
  DialogTrigger,
  Popover as AriaPopover,
} from 'react-aria-components/Popover'
import { panel } from '../../input/app/panel.js'
import { FocusTrigger, triggerButton, type TriggerProps } from './Menu.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import { useLayer } from '../../ground/app/layer.js'
import {
  OverlayScope,
  useOverlayScope,
  useOverlayState,
} from '../../ground/app/overlay.js'

type PopoverProps = TriggerProps & { children: ReactNode }

/** Any content in a dialog opened from a trigger, which names it. Inside
 *  another `Popover` or `Menu` it opens focus mode instead, titled by the
 *  trigger, over the panel that holds it. */
export function Popover(props: PopoverProps) {
  return useOverlayScope()?.kind === 'popover' ? (
    <Focused {...props} />
  ) : (
    <Floating {...props} />
  )
}

function Floating({ children, ...trigger }: PopoverProps) {
  usePressableStyle()
  const { locate, raise, portal, layer } = useLayer()
  const id = useId()
  const overlay = useOverlayState('popover', id)
  return (
    <DialogTrigger {...overlay}>
      {triggerButton(trigger, locate, 'dialog')}
      {layer}
      <AriaPopover
        ref={raise}
        {...panel({ ...trigger, surface: true })}
        shouldCloseOnInteractOutside={(el) =>
          !el.closest('[data-react-aria-top-layer]')
        }
        UNSTABLE_portalContainer={portal}
      >
        <AriaDialog>
          <OverlayScope value={{ id, kind: 'popover' }}>
            {children}
          </OverlayScope>
        </AriaDialog>
      </AriaPopover>
    </DialogTrigger>
  )
}

function Focused({ children, ...trigger }: PopoverProps) {
  return <FocusTrigger trigger={trigger}>{children}</FocusTrigger>
}
