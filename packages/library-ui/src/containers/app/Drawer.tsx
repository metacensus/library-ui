import type { ReactNode } from 'react'
import {
  Dialog,
  Heading,
  Modal,
  ModalOverlay,
} from 'react-aria-components/Modal'
import { Button } from '../../input/Button.js'
import { cn } from '../../ground/cn.js'
import type { Naming } from './Dialog.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import { useOverlay } from '../../ground/app/overlay.js'

type DrawerProps = Naming & {
  open: boolean
  /** Called when the drawer closes by Escape, the close control or a press
   *  on the backdrop; not when `open` goes false. */
  onClose: () => void
  /** The edge it slides in from. */
  side?: 'start' | 'end'
  closeLabel?: ReactNode
  /** On the panel, to size it. */
  className?: string
  children?: ReactNode
}

/** A modal panel against the start or end edge, full height. `open` is the
 *  parent's truth, as on Dialog. React Aria contains focus, hides the page and
 *  returns focus to the opener; it renders nothing until hydrated. */
export function Drawer({
  open,
  onClose,
  side = 'end',
  title,
  label,
  closeLabel = 'Close',
  className,
  children,
}: DrawerProps) {
  usePressableStyle()
  useOverlay('drawer', open, { close: onClose })
  return (
    <ModalOverlay
      isOpen={open}
      onOpenChange={(o) => o || onClose()}
      isDismissable
      className="mc-drawer-overlay"
    >
      <Modal className={cn('mc-drawer', `mc-drawer-${side}`, className)}>
        <Dialog className="mc-drawer-dialog" aria-label={label}>
          <div className="mc-dialog-header">
            {title !== undefined && (
              <Heading slot="title" level={2} className="mc-dialog-title">
                {title}
              </Heading>
            )}
            <Button variant="secondary" autoFocus onClick={onClose}>
              {closeLabel}
            </Button>
          </div>
          <div className="mc-dialog-body">{children}</div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
