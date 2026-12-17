import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../input/Button.js'
import { cn } from '../../ground/cn.js'
import type { Naming } from './Dialog.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import {
  openedFrom,
  returnFocus,
  useOverlay,
} from '../../ground/app/overlay.js'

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
 *  moves to the close control on open, and returns to what held it when the
 *  drawer closes, or to the trigger of the overlay that did where that has left
 *  the page. */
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
  const [panel, setPanel] = useState<HTMLElement | null>(null)
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const opener = openedFrom()
    return () => {
      if (document.activeElement === document.body) returnFocus(opener)
    }
  }, [open])
  // Whenever the panel mounts, as it does again once hydrated.
  useEffect(() => {
    close.current?.focus({ preventScroll: true })
  }, [panel])
  if (!open) return null
  const section = (
    <section
      ref={setPanel}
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
