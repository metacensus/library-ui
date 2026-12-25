import {
  useEffect,
  useId,
  useCallback,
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
  type Opener,
} from '../../ground/app/overlay.js'
import { useExit } from '../../ground/app/exit.js'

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
  const node = useRef<HTMLElement | null>(null)
  const close = useRef<HTMLButtonElement>(null)
  const opener = useRef<Opener | null>(null)
  const attach = useCallback((el: HTMLElement | null) => {
    node.current = el
    setPanel(el)
  }, [])
  // Closed, it stays inert while it slides out.
  const { present, exiting } = useExit(open, node)
  useEffect(() => {
    if (!open) return
    // Effects run again under StrictMode, with focus already on the close
    // control: the opener is only what held focus outside the panel.
    if (!node.current?.contains(document.activeElement))
      opener.current = openedFrom()
    return () => {
      const active = document.activeElement
      if (
        opener.current &&
        (active === document.body || node.current?.contains(active))
      )
        returnFocus(opener.current)
    }
  }, [open])
  // Whenever the panel mounts, as it does again once hydrated, or opens again
  // while it slides out.
  useEffect(() => {
    if (open) close.current?.focus({ preventScroll: true })
  }, [panel, open])
  if (!present) return null
  const section = (
    <section
      ref={attach}
      role="dialog"
      aria-label={label}
      aria-labelledby={title === undefined ? undefined : titleId}
      className={cn('mc-drawer', `mc-drawer-${side}`, className)}
      data-exiting={exiting || undefined}
      inert={exiting}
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
