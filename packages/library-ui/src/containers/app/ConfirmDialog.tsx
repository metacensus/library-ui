import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Button } from '../../input/Button.js'
import { FormActions, SubmitButton } from '../../input/form.js'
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
  /** Called by Cancel (or the lone Close), Escape, a press on the backdrop,
   *  and once a confirmed step's done has shown. */
  onClose: () => void
  className?: string
} & (
  | {
      /** The step, in words: "Send to QC". Not empty: no name made up for the
       *  button would be the step. */
      confirmLabel: L extends '' ? never : L
      /** The confirm's words while the step runs, "Sending to QC". */
      pendingLabel?: string
      /** Its words once the step is done, "Sent to QC". */
      doneLabel?: string
      /** Its words after the step failed. */
      retryLabel?: string
      /** The step destroys or discards: the confirm is Button's `danger`. */
      danger?: boolean
      /** Takes the step. A returned promise holds the dialog busy, the
       *  confirm saying `pendingLabel`; resolved, `doneLabel` shows and the
       *  dialog closes; rejected, it stays, saying the rejection's message
       *  above the buttons, and the confirm says `retryLabel`. */
      onConfirm: () => void | Promise<unknown>
    }
  | {
      confirmLabel?: undefined
      pendingLabel?: undefined
      doneLabel?: undefined
      retryLabel?: undefined
      danger?: undefined
      onConfirm?: undefined
    }
)

/** A question before a step that cannot be taken back here: a small
 *  `alertdialog` on `Dialog`, stacked over an open one, its question the title, its consequence the
 *  body, and the confirm and Cancel its only buttons, in a `FormActions`.
 *  With no confirm it states a refusal, and Close is its only button. Focus
 *  opens on Cancel, so a second Enter does not take the step. `open` is the
 *  parent's truth: set it false in `onClose`, and in a synchronous
 *  `onConfirm`. */
export function ConfirmDialog<L extends string = string>({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = confirmLabel !== undefined ? 'Cancel' : 'Close',
  pendingLabel = confirmLabel,
  doneLabel = 'Done',
  retryLabel = 'Try again',
  danger = false,
  onConfirm,
  onClose,
  className,
}: ConfirmDialogProps<L>) {
  const cancel = useRef<HTMLButtonElement>(null)
  const bodyId = useId()
  const [failed, setFailed] = useState(false)

  // Dialog's own effect, a child's, has opened the dialog by the time this runs.
  useEffect(() => {
    if (!open) return
    setFailed(false)
    cancel.current?.focus()
  }, [open])

  const close = (
    <Button
      ref={cancel}
      variant={onConfirm ? 'text' : 'primary'}
      onClick={onClose}
    >
      {cancelLabel}
    </Button>
  )

  return (
    <Modal
      kind="confirm"
      open={open}
      onClose={onClose}
      title={title}
      closeControl={false}
      size="small"
      role="alertdialog"
      aria-describedby={bodyId}
      className={cn('mc-confirm', className)}
      onSubmit={
        onConfirm &&
        (() => {
          const result = onConfirm()
          if (!(result instanceof Promise)) return
          setFailed(false)
          return result.catch((reason: unknown) => {
            setFailed(true)
            throw reason
          })
        })
      }
      footer={
        onConfirm ? (
          <FormActions
            action={
              <SubmitButton
                danger={danger}
                pendingLabel={pendingLabel!}
                doneLabel={doneLabel}
              >
                {failed ? retryLabel : confirmLabel}
              </SubmitButton>
            }
            secondaryActions={close}
          />
        ) : (
          <FormActions action={close} />
        )
      }
    >
      <div id={bodyId}>{children}</div>
    </Modal>
  )
}
