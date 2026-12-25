import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type DialogHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { UNSAFE_PortalProvider } from 'react-aria/PortalProvider'
import { IconButton } from '../../input/app/IconButton.js'
import { Form } from '../../input/form.js'
import { cn } from '../../ground/cn.js'
import { CloseIcon } from '../../glyphs/icons/CloseIcon.js'

export type Naming =
  { title: ReactNode; label?: undefined } | { title?: undefined; label: string }

type FormProps = ComponentProps<typeof Form>

type DialogProps = Naming &
  Omit<
    DialogHTMLAttributes<HTMLDialogElement>,
    'open' | 'title' | 'onClose' | 'onSubmit'
  > & {
    open: boolean
    /** Called when the dialog closes by Escape, the close control or a press
     *  on the backdrop, never while `busy`, and once a submit's done has
     *  shown; not when `open` goes false. */
    onClose: () => void
    /** Under the title, in the secondary ink; it describes the dialog. */
    description?: ReactNode
    /** The close control's name and tooltip. */
    closeLabel?: string
    /** Whether the header shows a close control; `false` leaves Escape and
     *  the backdrop as the ways out. */
    closeControl?: boolean
    /** Whether a press on the backdrop closes it; `false` leaves Escape and the
     *  close control. */
    backdropClose?: boolean
    /** While a step runs: nothing the reader does closes it. `open` going false
     *  still does. */
    busy?: boolean
    /** The actions, a `FormActions`, pinned under the body, which scrolls
     *  alone above it. */
    footer?: ReactNode
    /** Its widest: `small` 24rem, `medium` 32rem, `large` 48rem; an edge
     *  dialog's `large` is 40rem. */
    size?: 'small' | 'medium' | 'large'
    /** `center` by default, a bottom sheet below 36rem of viewport; `start`
     *  or `end`, full height against that edge. */
    side?: 'center' | 'start' | 'end'
    /** Makes the panel a `Form`, so a `SubmitButton` in the footer submits and
     *  Enter in a field does. A returned promise holds the dialog busy;
     *  resolved, its done shows for 600ms and then `onClose` is called. */
    onSubmit?: FormProps['onSubmit']
    /** As `Form`'s. */
    status?: FormProps['status']
    error?: FormProps['error']
  }

/** How long a submit's done shows before the dialog closes, in ms. */
const DONE_FOR = 600

/** A modal on the native `<dialog>`: the browser gives the inert background,
 *  Escape and the top layer, and this returns focus to the opener. A header
 *  holds the title, its description and a close control; the body scrolls
 *  alone; the footer holds the actions. Centred, it grows in; below 36rem of
 *  viewport it is a sheet rising from the bottom; against an edge, it slides
 *  in from it. Every React Aria panel opened inside, a link's preview among
 *  them, portals into one layer within it, shown above it in the top layer.
 *  `open` is the parent's truth: set it false in `onClose`. A `title` is the
 *  visible heading and names the dialog; without one, `label` does. */
export function Dialog({
  open,
  onClose,
  title,
  label,
  description,
  closeLabel = 'Close',
  closeControl = true,
  backdropClose = true,
  busy: held = false,
  footer,
  size = 'medium',
  side = 'center',
  onSubmit,
  status,
  error,
  className,
  children,
  ...props
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const layer = useRef<HTMLSpanElement>(null)
  const opener = useRef<Element | null>(null)
  const closing = useRef(false)
  const pressedOutside = useRef(false)
  const headingId = useId()
  const descriptionId = useId()
  const latest = useRef(onClose)
  useEffect(() => {
    latest.current = onClose
  })

  // A submit's own promise, where the caller holds no `status`.
  const [own, setOwn] = useState<'idle' | 'pending' | 'done'>('idle')
  const phase = status ?? own
  const busy = held || phase === 'pending' || phase === 'done'

  useEffect(() => {
    const dialog = ref.current!
    if (open && !dialog.open) {
      opener.current = document.activeElement
      setOwn('idle')
      dialog.showModal()
      // Shown after the dialog, so it sits above it in the top layer.
      layer.current!.showPopover()
    } else if (!open && dialog.open) {
      // The close event this raises is the parent's own doing; `closed` skips it.
      closing.current = true
      dialog.close()
    }
  }, [open])

  // Done shows, then the dialog closes.
  useEffect(() => {
    if (!open || phase !== 'done') return
    const timer = setTimeout(() => latest.current(), DONE_FOR)
    return () => clearTimeout(timer)
  }, [open, phase])

  // With focus out of the dialog (its focused control went `disabled` or was
  // removed), no keydown reaches the handler below and Chromium ignores a
  // repeated cancelled `cancel`; this bubble listener, which runs after React's
  // root handlers so SearchInput clears first, holds Escape there.
  useEffect(() => {
    if (!open || !busy) return
    const hold = (e: KeyboardEvent) => {
      if (e.key === 'Escape') e.preventDefault()
    }
    document.addEventListener('keydown', hold)
    return () => document.removeEventListener('keydown', hold)
  }, [open, busy])

  const closed = () => {
    if (layer.current?.matches(':popover-open')) layer.current.hidePopover()
    // A selection left in the closed dialog is unseen, yet still copied.
    const selection = getSelection()
    if (selection?.anchorNode && ref.current?.contains(selection.anchorNode))
      selection.removeAllRanges()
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

  const submit: FormProps['onSubmit'] | undefined =
    onSubmit &&
    ((event, data) => {
      const result = onSubmit(event, data)
      if (status !== undefined || !(result instanceof Promise)) return result
      setOwn('pending')
      return result.then(
        (value) => {
          setOwn('done')
          return value
        },
        (reason: unknown) => {
          setOwn('idle')
          throw reason
        },
      )
    })

  const described = [
    description != null ? descriptionId : undefined,
    props['aria-describedby'],
  ]
    .filter(Boolean)
    .join(' ')

  const panel = (
    <UNSAFE_PortalProvider getContainer={() => layer.current}>
      {(title !== undefined || closeControl) && (
        <div className="mc-dialog-header">
          {title !== undefined && (
            <div className="mc-dialog-heading">
              <h2 id={headingId} className="mc-dialog-title mc-type-title">
                {title}
              </h2>
              {description != null && (
                <p id={descriptionId} className="mc-dialog-description">
                  {description}
                </p>
              )}
            </div>
          )}
          {closeControl && (
            <IconButton
              icon={<CloseIcon />}
              label={closeLabel}
              variant="text"
              softDisabled={busy}
              className="mc-dialog-close"
              onClick={() => ref.current!.close()}
            />
          )}
        </div>
      )}
      <div className="mc-dialog-body">{children}</div>
      {footer != null && <div className="mc-dialog-footer">{footer}</div>}
    </UNSAFE_PortalProvider>
  )

  return (
    <dialog
      {...props}
      ref={ref}
      className={cn(
        'mc-dialog',
        `mc-dialog-${size}`,
        side !== 'center' && 'mc-drawer',
        className,
      )}
      data-side={side}
      aria-labelledby={title !== undefined ? headingId : undefined}
      aria-label={label}
      aria-describedby={described || undefined}
      aria-busy={busy || undefined}
      // Chromium ignores a second cancelled `cancel` when the reader has done
      // nothing in between, so while busy Escape's default is stopped here, on
      // the way up: a handler inside, such as SearchInput's clear, runs first.
      onKeyDown={(e) => {
        props.onKeyDown?.(e)
        if (busy && e.key === 'Escape') e.preventDefault()
      }}
      onCancel={(e) => {
        props.onCancel?.(e)
        if (busy) e.preventDefault()
      }}
      onClose={closed}
      onPointerDown={(e) => (pressedOutside.current = outside(e))}
      onClick={(e) => {
        if (backdropClose && !busy && pressedOutside.current && outside(e))
          ref.current!.close()
        pressedOutside.current = false
      }}
    >
      {submit ? (
        <Form
          className="mc-dialog-panel"
          onSubmit={submit}
          status={status}
          error={error}
          doneFor={DONE_FOR * 2}
        >
          {panel}
        </Form>
      ) : (
        <div className="mc-dialog-panel">{panel}</div>
      )}
      <span ref={layer} popover="manual" className="mc-panel-layer" />
    </dialog>
  )
}
