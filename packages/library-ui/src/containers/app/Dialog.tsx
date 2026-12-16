import {
  useEffect,
  useId,
  useRef,
  type DialogHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { Button } from '../../input/Button.js'
import { cn } from '../../ground/cn.js'
import { useOverlay, type OverlayKind } from '../../ground/app/overlay.js'

export type Naming =
  { title: ReactNode; label?: undefined } | { title?: undefined; label: string }

/** A level of the trail below the root: its breadcrumb text and its content. */
export type DialogLevel = { title: ReactNode; content: ReactNode }

type DialogProps = Naming &
  Omit<
    DialogHTMLAttributes<HTMLDialogElement>,
    'open' | 'title' | 'onClose'
  > & {
    open: boolean
    /** Called when the dialog closes by Escape, the close control or a press
     *  on the backdrop, never while `busy`; not when `open` goes false. */
    onClose: () => void
    closeLabel?: ReactNode
    /** Whether the header shows a close button; `false` leaves Escape and the
     *  backdrop as the ways out. */
    closeControl?: boolean
    /** Whether a press on the backdrop closes it; `false` leaves Escape and the
     *  close control. */
    backdropClose?: boolean
    /** While a step runs: nothing the reader does closes it. `open` going false
     *  still does. */
    busy?: boolean
    /** The breadcrumb's name for assistive technology. */
    trailLabel?: string
  } & (
    | { levels?: undefined; onBack?: undefined }
    | {
        /** The levels pushed into the open dialog, shallowest first, below
         *  the root (`children` under `title` or `label`). The deepest shows
         *  and the shallower ones stay mounted, hidden; push by appending,
         *  and clear the list when `open` goes false. */
        levels: DialogLevel[]
        /** Called with the number of levels to keep when a breadcrumb step or
         *  Escape goes back: set `levels` to its first `depth`. */
        onBack: (depth: number) => void
      }
  )

/** Focus mode, on the native `<dialog>`: the browser gives the inert
 *  background and the top layer, the overlay stack Escape, and this returns
 *  focus to the opener. `open` is the parent's truth: set it false in
 *  `onClose`. A `title` is the visible heading and names the dialog; without
 *  one, `label` does. With `levels` the header is a breadcrumb: deeper content
 *  replaces the shallower, and the breadcrumb and Escape step back. */
export function Dialog(props: DialogProps) {
  return <Modal {...props} kind="focus" />
}

/** `Dialog` as the overlay `kind` it holds in the stack: `ConfirmDialog` is a
 *  `confirm`, which stacks over a `Dialog` instead of closing it. */
export function Modal({
  kind,
  open,
  onClose,
  title,
  label,
  closeLabel = 'Close',
  closeControl = true,
  backdropClose = true,
  busy = false,
  trailLabel = 'Breadcrumb',
  levels,
  onBack,
  className,
  children,
  ...props
}: DialogProps & { kind: Extract<OverlayKind, 'focus' | 'confirm'> }) {
  const ref = useRef<HTMLDialogElement>(null)
  const opener = useRef<Element | null>(null)
  const showing = useRef(false)
  const pressedOutside = useRef(false)
  const headingId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const depth = levels?.length ?? 0
  const shown = useRef(depth)
  useOverlay(kind, open, {
    close: (replaced) => {
      if (busy) return
      if (depth > 0 && !replaced) onBack!(depth - 1)
      else dismiss()
    },
  })

  // A level swaps the content under focus, so focus moves to its heading,
  // focusable only until it is left (a dialog opens on its first focusable),
  // or, with no heading, to the first focusable of the content shown.
  useEffect(() => {
    const dialog = ref.current!
    if (shown.current !== depth && dialog.open) {
      const el = heading.current
      if (el) {
        el.tabIndex = -1
        el.focus({ preventScroll: true })
        el.addEventListener('blur', () => el.removeAttribute('tabindex'), {
          once: true,
        })
      } else
        dialog
          .querySelector<HTMLElement>(
            '.mc-dialog-body:not([hidden]) :is(a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"]))',
          )
          ?.focus({ preventScroll: true })
    }
    shown.current = depth
  }, [depth])

  useEffect(() => {
    const dialog = ref.current!
    if (open && !dialog.open) {
      opener.current = document.activeElement
      dialog.showModal()
      showing.current = true
    } else if (!open && dialog.open) {
      dialog.close()
      settle(false)
    }
  }, [open])

  // Once per showing, as the dialog closes: focus goes back to the opener and,
  // unless the parent closed it, `onClose` is called.
  const settle = (byReader: boolean) => {
    if (!showing.current) return
    showing.current = false
    const back = opener.current
    opener.current = null
    if (back instanceof HTMLElement && back.isConnected)
      back.focus({ preventScroll: true })
    if (byReader) onClose()
  }

  // Settled at once, not on the `close` event, which the browser raises as a
  // later task, after the next key can land: a press reopening the dialog then
  // finds `open` still true and opens nothing.
  const dismiss = () => {
    ref.current!.close()
    settle(true)
  }

  // The backdrop is the dialog element itself, outside its box.
  const outside = (event: MouseEvent<HTMLDialogElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    return (
      event.target === event.currentTarget &&
      (event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom)
    )
  }

  return (
    <dialog
      {...props}
      ref={ref}
      className={cn('mc-dialog', className)}
      aria-labelledby={title !== undefined || depth > 0 ? headingId : undefined}
      aria-label={label}
      aria-busy={busy || undefined}
      onCancel={(e) => {
        // An inner dialog's event bubbles through React's tree to this one.
        if (e.target !== e.currentTarget) return
        props.onCancel?.(e)
        if (busy || depth > 0) e.preventDefault()
        if (!busy && depth > 0) onBack!(depth - 1)
      }}
      // A close the browser makes itself; one raised by a close already
      // settled, or arriving after the dialog reopened, finds nothing to do.
      onClose={(e) => {
        if (e.target === e.currentTarget && !e.currentTarget.open) settle(true)
      }}
      onPointerDown={(e) => (pressedOutside.current = outside(e))}
      onClick={(e) => {
        if (backdropClose && !busy && pressedOutside.current && outside(e))
          dismiss()
        pressedOutside.current = false
      }}
    >
      {(title !== undefined || closeControl || depth > 0) && (
        <div className="mc-dialog-header">
          {depth > 0 ? (
            <nav aria-label={trailLabel} className="mc-dialog-trail">
              <ol role="list" className="mc-dialog-trail-list">
                {[title ?? label, ...levels!.map((l) => l.title)].map(
                  (crumb, i) => (
                    <li key={i}>
                      {i < depth ? (
                        <button
                          type="button"
                          className="mc-dialog-crumb"
                          aria-disabled={busy || undefined}
                          onClick={() => {
                            if (!busy) onBack!(i)
                          }}
                        >
                          {crumb}
                        </button>
                      ) : (
                        <h2
                          ref={heading}
                          id={headingId}
                          aria-current="page"
                          className="mc-dialog-title"
                        >
                          {crumb}
                        </h2>
                      )}
                    </li>
                  ),
                )}
              </ol>
            </nav>
          ) : (
            title !== undefined && (
              <h2 ref={heading} id={headingId} className="mc-dialog-title">
                {title}
              </h2>
            )
          )}
          {closeControl && (
            <Button
              variant="secondary"
              aria-disabled={busy || undefined}
              onClick={() => {
                if (!busy) dismiss()
              }}
            >
              {closeLabel}
            </Button>
          )}
        </div>
      )}
      {[children, ...(levels ?? []).map((l) => l.content)].map((body, i) => (
        <div key={i} className="mc-dialog-body" hidden={i !== depth}>
          {body}
        </div>
      ))}
    </dialog>
  )
}
