import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Button } from '../../controls/Button.js'
import { cn } from '../../foundations/cn.js'
import { Dialog } from './Dialog.js'

type ConfirmDialogProps = {
  open: boolean
  /** The question: "Send task 4 to QC?" It is the dialog's heading and name. */
  title: string
  /** What will happen. It describes the dialog. */
  children: ReactNode
  /** The step, in words: "Send to QC". */
  confirmLabel: string
  cancelLabel?: string
  /** The step destroys or discards: the confirm is Button's `danger`. */
  danger?: boolean
  onConfirm: () => void
  /** Called by Cancel, Escape and a press on the backdrop. */
  onCancel: () => void
  className?: string
}

/** A question before a step that cannot be taken back here: an `alertdialog`
 *  on `Dialog`, with Cancel and the confirm as its only buttons. Focus opens
 *  on Cancel, so a second Enter does not take the step. `open` is the
 *  parent's truth: set it false in `onConfirm` and `onCancel`. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onCancel,
  className,
}: ConfirmDialogProps) {
  const actions = useRef<HTMLDivElement>(null)
  const bodyId = useId()

  // Dialog's own effect, a child's, has opened the dialog by the time this runs.
  useEffect(() => {
    if (open) actions.current?.querySelector('button')?.focus()
  }, [open])

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      closeControl={false}
      role="alertdialog"
      aria-describedby={bodyId}
      className={cn('mc-confirm', className)}
    >
      <div id={bodyId}>{children}</div>
      <div ref={actions} className="mc-confirm-actions">
        <Button variant="secondary" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  )
}
