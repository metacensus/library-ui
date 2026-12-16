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
import { useOverlay } from '../../ground/app/overlay.js'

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
export function Dialog({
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
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const opener = useRef<Element | null>(null)
  const closing = useRef(false)
  const pressedOutside = useRef(false)
  const headingId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const depth = levels?.length ?? 0
  const shown = useRef(depth)
  useOverlay('focus', open, {
    close: () => {
      if (busy) return
      if (depth > 0) onBack!(depth - 1)
      else ref.current!.close()
    },
  })

  // A level swaps the content under focus, so focus moves to its heading,
  // focusable only until it is left: a dialog opens on its first focusable.
  useEffect(() => {
    const el = heading.current
    if (shown.current !== depth && el) {
      el.tabIndex = -1
      el.focus({ preventScroll: true })
      el.addEventListener('blur', () => el.removeAttribute('tabindex'), {
        once: true,
      })
    }
    shown.current = depth
  }, [depth])

  useEffect(() => {
    const dialog = ref.current!
    if (open && !dialog.open) {
      opener.current = document.activeElement
      dialog.showModal()
    } else if (!open && dialog.open) {
      // The close event this raises is the parent's own doing; `closed` skips it.
      closing.current = true
      dialog.close()
    }
  }, [open])

  // With focus out of the dialog (its focused control went `disabled` or was
  // removed), no keydown reaches the handler below and Chromium ignores a
  // repeated cancelled `cancel`; this bubble listener holds Escape there.
  useEffect(() => {
    if (!open || !busy) return
    const hold = (e: KeyboardEvent) => {
      if (e.key === 'Escape') e.preventDefault()
    }
    document.addEventListener('keydown', hold)
    return () => document.removeEventListener('keydown', hold)
  }, [open, busy])

  const closed = () => {
    const back = opener.current
    opener.current = null
    if (back instanceof HTMLElement && back.isConnected)
      back.focus({ preventScroll: true })
    if (closing.current) closing.current = false
    else onClose()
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
      // Chromium ignores a second cancelled `cancel` when the reader has done
      // nothing in between, so while busy Escape's default is stopped here, on
      // the way up; the overlay stack has already given Escape to anything open
      // above it, such as SearchInput's clear.
      onKeyDown={(e) => {
        props.onKeyDown?.(e)
        if (busy && e.key === 'Escape') e.preventDefault()
      }}
      onCancel={(e) => {
        props.onCancel?.(e)
        if (busy || depth > 0) e.preventDefault()
        if (!busy && depth > 0) onBack!(depth - 1)
      }}
      onClose={closed}
      onPointerDown={(e) => (pressedOutside.current = outside(e))}
      onClick={(e) => {
        if (backdropClose && !busy && pressedOutside.current && outside(e))
          ref.current!.close()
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
              <h2
                ref={heading}
                id={headingId}

                className="mc-dialog-title"
              >
                {title}
              </h2>
            )
          )}
          {closeControl && (
            <Button
              variant="secondary"
              aria-disabled={busy || undefined}
              onClick={() => {
                if (!busy) ref.current!.close()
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
