import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Button } from '../../input/Button.js'
import { cn } from '../../ground/cn.js'
import type { Naming } from './Dialog.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import { useOverlay } from '../../ground/app/overlay.js'

type DrawerProps = Naming & {
  open: boolean
  /** Called when the drawer closes by Escape or the close control; not when
   *  `open` goes false. */
  onClose: () => void
  /** The edge it slides in from. */
  side?: 'start' | 'end'
  closeLabel?: ReactNode
  /** On the panel, to size it. */
  className?: string
  children?: ReactNode
}

/** A non-modal panel against the start or end edge, full height, 480px wide at
 *  most. The page behind stays interactive and readable. `open` is the
 *  parent's truth, as on Dialog. Focus moves to the close control on open and
 *  returns to what held it when the drawer closes. */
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
  const titleId = useId()
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const opener = document.activeElement
    close.current?.focus({ preventScroll: true })
    return () => {
      if (
        opener instanceof HTMLElement &&
        document.activeElement === document.body
      )
        opener.focus({ preventScroll: true })
    }
  }, [open])
  if (!open) return null
  return (
    <section
      role="dialog"
      aria-label={label}
      aria-labelledby={title === undefined ? undefined : titleId}
      className={cn('mc-drawer', `mc-drawer-${side}`, className)}
    >
      <div className="mc-dialog-header">
        {title !== undefined && (
          <h2 id={titleId} className="mc-dialog-title">
            {title}
          </h2>
        )}
        <Button ref={close} variant="secondary" onClick={onClose}>
          {closeLabel}
        </Button>
      </div>
      <div className="mc-dialog-body">{children}</div>
    </section>
  )
}
