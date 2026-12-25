import { useId, type ReactNode } from 'react'
import {
  Dialog as AriaDialog,
  DialogTrigger,
  Popover as AriaPopover,
} from 'react-aria-components/Popover'
import { panel } from '../../input/app/panel.js'
import {
  FocusTrigger,
  opening,
  triggerButton,
  type OpenerProps,
  type TriggerProps,
} from './Menu.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import { useLayer } from '../../ground/app/layer.js'
import {
  OverlayScope,
  useOverlayScope,
  useOverlayState,
} from '../../ground/app/overlay.js'

type PopoverProps = (
  | (TriggerProps & { opener?: never })
  | (OpenerProps & { trigger?: never; variant?: never })
) & {
  /** The function receives what closes the popover, for an action in it. */
  children: ReactNode | ((close: () => void) => ReactNode)
}

/** Any content in a dialog opened from a trigger, which names it, or from
 *  the app's `opener`, with `label` naming it. Inside another `Popover` or
 *  `Menu` it opens focus mode instead, titled by the trigger or `label`, over
 *  the panel that holds it. */
export function Popover(props: PopoverProps) {
  return useOverlayScope()?.kind === 'popover' ? (
    <Focused {...props} />
  ) : (
    <Floating {...props} />
  )
}

function Floating({ children, ...trigger }: PopoverProps) {
  usePressableStyle()
  const { refs, locate, raise, portal, layer } = useLayer()
  const id = useId()
  const overlay = useOverlayState('popover', id, refs)
  return (
    <DialogTrigger {...overlay}>
      {trigger.opener
        ? opening(trigger.opener, { ref: locate })
        : triggerButton(trigger, locate, 'dialog')}
      {layer}
      <AriaPopover
        ref={raise}
        {...panel({ ...trigger, surface: true })}
        UNSTABLE_portalContainer={portal}
      >
        <AriaDialog aria-label={trigger.opener && trigger.label}>
          <OverlayScope value={{ id, kind: 'popover' }}>
            {typeof children === 'function'
              ? children(() => overlay.onOpenChange(false))
              : children}
          </OverlayScope>
        </AriaDialog>
      </AriaPopover>
    </DialogTrigger>
  )
}

function Focused({ children, ...trigger }: PopoverProps) {
  return <FocusTrigger trigger={trigger}>{children}</FocusTrigger>
}
