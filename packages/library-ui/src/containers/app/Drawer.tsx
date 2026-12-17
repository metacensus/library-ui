import {
  useEffect,
  useId,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../input/Button.js'
import { cn } from '../../ground/cn.js'
import type { Naming } from './Dialog.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import { useOverlay } from '../../ground/app/overlay.js'

const unchanging = () => () => {}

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
 *  most, rendered into the end of `<body>` once hydrated, so a size container
 *  or a stacking context around it does not place it. The page behind stays
 *  interactive and readable. `open` is the parent's truth, as on Dialog. Focus
 *  moves to the close control on open and returns to what held it when the
 *  drawer closes. */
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
  const mounted = useSyncExternalStore(
    unchanging,
    () => true,
    () => false,
  )
  const titleId = useId()
  const panel = useRef<HTMLElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const opener = useRef<Element | null>(null)
  useEffect(() => {
    if (!open) return
    // Effects run again under StrictMode, with focus already on the close
    // control: the opener is only what held focus outside the panel.
    if (!panel.current?.contains(document.activeElement))
      opener.current = document.activeElement
    close.current?.focus({ preventScroll: true })
    return () => {
      const back = opener.current
      if (
        back instanceof HTMLElement &&
        document.activeElement === document.body
      )
        back.focus({ preventScroll: true })
    }
  }, [open])
  if (!open) return null
  const section = (
    <section
      ref={panel}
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
  return mounted ? createPortal(section, document.body) : section
}
