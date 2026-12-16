import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Button } from '../../input/Button.js'
import { cn } from '../../ground/cn.js'
import { Modal } from './Dialog.js'

type ConfirmDialogProps<L extends string> = {
  open: boolean
  /** The question, "Send task 4 to QC?", or, with no confirm, what cannot go
   *  ahead: "This panel can't be deleted". The dialog's heading and name. */
  title: string
  /** What will happen, or why it cannot. It describes the dialog. */
  children: ReactNode
  /** "Cancel" beside a confirm; "Close" when it is the only button. */
  cancelLabel?: string
  /** Called by Cancel (or the lone Close), Escape and a press on the backdrop. */
  onCancel: () => void
  className?: string
} & (
  | {
      /** The step, in words: "Send to QC". Not empty: no name made up for the
       *  button would be the step. */
      confirmLabel: L extends '' ? never : L
      /** The step destroys or discards: the confirm is Button's `danger`. */
      danger?: boolean
      onConfirm: () => void
    }
  | { confirmLabel?: undefined; danger?: undefined; onConfirm?: undefined }
)

/** A question before a step that cannot be taken back here: an `alertdialog`
 *  on `Dialog`, with Cancel and the confirm as its only buttons. With no
 *  confirm it states a refusal, and Close is its only button. Focus opens on
 *  the first button, so a second Enter does not take the step. `open` is the
 *  parent's truth: set it false in `onConfirm` and `onCancel`. */
export function ConfirmDialog<L extends string = string>({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = confirmLabel !== undefined ? 'Cancel' : 'Close',
  danger = false,
  onConfirm,
  onCancel,
  className,
}: ConfirmDialogProps<L>) {
  const actions = useRef<HTMLDivElement>(null)
  const bodyId = useId()

  // Dialog's own effect, a child's, has opened the dialog by the time this runs.
  useEffect(() => {
    if (open) actions.current?.querySelector('button')?.focus()
  }, [open])

  return (
    <Modal
      kind="confirm"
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
        {confirmLabel !== undefined && (
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        )}
      </div>
    </Modal>
  )
}
