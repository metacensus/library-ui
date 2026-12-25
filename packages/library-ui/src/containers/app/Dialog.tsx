import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type DialogHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../input/Button.js'
import { cn } from '../../ground/cn.js'
import {
  OverlayHost,
  OverlayScope,
  closeWithin,
  openedFrom,
  returnFocus,
  useOverlay,
  useOverlayHost,
  useOverlayScope,
  type Host,
  type Joined,
  type Level,
  type Opener,
  type OverlayKind,
} from '../../ground/app/overlay.js'

export type Naming =
  { title: ReactNode; label?: undefined } | { title?: undefined; label: string }

/** A level of the trail below the root: its breadcrumb text and its content. */
export type DialogLevel = { title: ReactNode; content: ReactNode }

type DialogProps = Omit<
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
   *  still does. Another Dialog opened meanwhile waits, closed, until this is
   *  not busy, and then replaces it. */
  busy?: boolean
  /** The breadcrumb's name for assistive technology. */
  trailLabel?: string
} & (
    | (Naming & { levels?: undefined; onBack?: undefined; page?: undefined })
    | (Naming & {
        /** The levels pushed into the open dialog, shallowest first, below
         *  the root (`children` under `title` or `label`). The deepest shows
         *  and the shallower ones stay mounted, hidden; push by appending,
         *  and clear the list when `open` goes false. */
        levels: DialogLevel[]
        /** Called with the number of levels to keep when a breadcrumb step or
         *  Escape goes back: set `levels` to its first `depth`. A focus mode
         *  opened inside the dialog joins the trail after these levels, and is
         *  not counted in `depth`. */
        onBack: (depth: number) => void
        page?: undefined
      })
    | {
        /** The page the dialog opened from, the first crumb: there is no root
         *  content, so `levels` is never empty while open, the deepest level
         *  names the dialog, and stepping back to the page closes it through
         *  `onClose`. */
        page: NonNullable<ReactNode>
        levels: DialogLevel[]
        /** As above, never called with 0: that closes the dialog. */
        onBack: (depth: number) => void
        children?: undefined
        title?: undefined
        label?: undefined
      }
  )

/** Focus mode, on the native `<dialog>`: the browser gives the inert
 *  background and the top layer, the overlay stack Escape, and this returns
 *  focus to the opener. `open` is the parent's truth: set it false in
 *  `onClose`. A `title` is the visible heading and names the dialog; without
 *  one, `label` does. With `levels` the header is a breadcrumb: deeper content
 *  replaces the shallower, and the breadcrumb and Escape step back. A focus
 *  mode opened inside an open `Dialog` is a level of it, after `levels`, and
 *  its `onClose` is called when stepped back. */
export function Dialog(props: DialogProps) {
  return <Modal {...props} kind="focus" />
}

/** Marks the trail and the levels as part of a panel's layer, so a panel left
 *  open under a level does not hide them. */
const inLayer = { 'data-react-aria-top-layer': true }

type ModalProps = DialogProps & {
  kind: Extract<OverlayKind, 'focus' | 'confirm'>
}

/** `Dialog` as the overlay `kind` it holds in the stack: `ConfirmDialog` is a
 *  `confirm`, which stacks over a `Dialog` instead of closing it. A focus mode
 *  opened inside an open `Dialog` joins it as a level. */
export function Modal(props: ModalProps) {
  const host = useOverlayHost()
  return props.kind === 'focus' && host && props.open ? (
    <LevelModal {...props} host={host} />
  ) : (
    <NativeModal {...props} />
  )
}

/** A focus mode inside an open Dialog: no `<dialog>`, its content mounted in
 *  a body the host holds after its own, so React's state and context are kept. */
function LevelModal({
  host,
  onClose,
  title,
  label,
  busy = false,
  children,
}: ModalProps & { host: Host }) {
  const id = useId()
  const [opener] = useState(openedFrom)
  const [body, setBody] = useState<HTMLDivElement | null>(null)
  const joined = useRef<Joined>(null)
  const latest = useRef(onClose)
  useEffect(() => {
    latest.current = onClose
  })
  const level: Level = {
    title: title ?? label,
    busy,
    onClose: () => latest.current(),
    mount: setBody,
    opener,
  }
  useEffect(() => {
    const j = host.join(level)
    joined.current = j
    return j.leave
  }, [host])
  useEffect(() => joined.current?.update(level), [level.title, busy])
  useOverlay('focus', true, {
    close: (replaced) => {
      if (!replaced) joined.current?.back()
    },
    id,
  })
  return (
    body &&
    createPortal(
      <OverlayScope value={{ id, kind: 'focus' }}>{children}</OverlayScope>,
      body,
    )
  )
}

function NativeModal({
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
  page,
  className,
  children,
  ...props
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const opener = useRef<Opener | null>(null)
  const showing = useRef(false)
  const pressedOutside = useRef(false)
  const headingId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const id = useId()
  const outer = useOverlayScope()
  const [joined, setJoined] = useState<{ key: number; level: Level }[]>([])
  const keys = useRef(0)
  const departed = useRef<{ at: number; opener: Opener } | null>(null)
  const own = levels?.length ?? 0
  const depth = own + joined.length
  const shown = useRef(depth)
  // The trail is the caller's levels, then the focus modes opened inside, in
  // the order they opened. A step back to `keep` levels is held by `busy` on
  // the dialog or on a level it passes.
  const holds = (keep: number) =>
    busy || joined.slice(Math.max(keep - own, 0)).some((j) => j.level.busy)
  const back = (keep: number) => {
    if (holds(keep)) return
    if (page != null && keep === 0) return dismiss()
    for (const j of joined.slice(Math.max(keep - own, 0)).reverse())
      j.level.onClose()
    if (keep < own) onBack!(keep)
  }
  const latest = useRef({ joined, own, back })
  useEffect(() => {
    latest.current = { joined, own, back }
  })
  const host = useMemo<Host>(
    () => ({
      id,
      join: (level) => {
        const key = keys.current++
        setJoined((all) => [...all, { key, level }])
        return {
          update: (next) =>
            setJoined((all) =>
              all.map((j) => (j.key === key ? { key, level: next } : j)),
            ),
          leave: () => {
            // Stepping back past several levels returns to the shallowest's.
            const at = latest.current.joined.findIndex((j) => j.key === key)
            if (at >= 0 && at < (departed.current?.at ?? Infinity))
              departed.current = {
                at,
                opener: latest.current.joined[at]!.level.opener,
              }
            setJoined((all) => all.filter((j) => j.key !== key))
          },
          back: () => {
            const now = latest.current
            now.back(now.own + now.joined.findIndex((j) => j.key === key))
          },
        }
      },
    }),
    [id],
  )
  const waiting = useOverlay(kind, open, {
    close: (replaced) => {
      if (depth > 0 && !replaced) back(depth - 1)
      else if (!holds(0)) dismiss()
    },
    id: kind === 'focus' ? id : undefined,
    busy: holds(0),
  })
  const visible = open && !waiting

  // A level swaps the content under focus, so focus moves to its heading,
  // focusable only until it is left, or, with no heading, to the first
  // focusable of the content shown. Stepping back from a focus mode opened
  // inside returns focus to what opened it, while that is shown.
  useEffect(() => {
    const dialog = ref.current!
    const left = departed.current?.opener
    departed.current = null
    if (shown.current !== depth && dialog.open) {
      const el = heading.current
      const returned = depth < shown.current && left && returnFocus(left)
      if (!returned && el) {
        el.tabIndex = -1
        el.focus({ preventScroll: true })
        el.addEventListener('blur', () => el.removeAttribute('tabindex'), {
          once: true,
        })
      } else if (!returned)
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
    if (visible && !dialog.open) {
      opener.current = openedFrom()
      reveal(dialog)
      dialog.showModal()
      showing.current = true
    } else if (!visible && dialog.open) {
      shut(dialog)
      popJoined()
      closeWithin(id)
      settle(false)
    }
  }, [visible])

  // Once per showing, as the dialog closes: focus goes back to the opener and,
  // unless the parent closed it, `onClose` is called.
  const settle = (byReader: boolean) => {
    if (!showing.current) return
    showing.current = false
    const back = opener.current
    opener.current = null
    if (back) returnFocus(back)
    if (byReader) onClose()
  }

  // Each focus mode opened inside resets its opener, deepest first.
  const popJoined = () => {
    for (const j of [...joined].reverse()) j.level.onClose()
  }

  // Settled at once, not on the `close` event, which the browser raises as a
  // later task, after the next key can land: a press reopening the dialog then
  // finds `open` still true and opens nothing.
  const dismiss = () => {
    shut(ref.current!)
    popJoined()
    closeWithin(id)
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
        if (holds(0) || depth > 0) e.preventDefault()
        if (depth > 0) back(depth - 1)
      }}
      // A close the browser makes itself; one raised by a close already
      // settled, or arriving after the dialog reopened, finds nothing to do.
      onClose={(e) => {
        if (e.target !== e.currentTarget || e.currentTarget.open) return
        hide(e.currentTarget)
        settle(true)
      }}
      onPointerDown={(e) => (pressedOutside.current = outside(e))}
      onClick={(e) => {
        if (backdropClose && !holds(0) && pressedOutside.current && outside(e))
          dismiss()
        pressedOutside.current = false
      }}
    >
      {(title !== undefined || closeControl || depth > 0) && (
        <div
          key={joined.length > 0 ? 'level' : 'root'}
          className="mc-dialog-header"
          {...(joined.length > 0 ? inLayer : {})}
        >
          {depth > 0 ? (
            <nav aria-label={trailLabel} className="mc-dialog-trail">
              <ol role="list" className="mc-dialog-trail-list">
                {[
                  page != null ? page : (title ?? label),
                  ...(levels ?? []).map((l) => l.title),
                  ...joined.map((j) => j.level.title),
                ].map((crumb, i) => (
                  <li key={i}>
                    {i < depth ? (
                      <button
                        type="button"
                        className="mc-dialog-crumb"
                        aria-disabled={holds(i) || undefined}
                        onClick={() => back(i)}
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
                ))}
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
              aria-disabled={holds(0) || undefined}
              onClick={() => {
                if (!holds(0)) dismiss()
              }}
            >
              {closeLabel}
            </Button>
          )}
        </div>
      )}
      <OverlayHost value={kind === 'focus' ? host : null}>
        <OverlayScope value={kind === 'focus' ? { id, kind: 'focus' } : outer}>
          {[children, ...(levels ?? []).map((l) => l.content)].map(
            (body, i) =>
              (i > 0 || page == null) && (
                <div key={i} className="mc-dialog-body" hidden={i !== depth}>
                  {body}
                </div>
              ),
          )}
        </OverlayScope>
      </OverlayHost>
      {joined.map(({ key, level }, i) => (
        <div
          key={key}
          ref={level.mount}
          className="mc-dialog-body"
          {...inLayer}
          hidden={own + 1 + i !== depth}
        />
      ))}
    </dialog>
  )
}

/** Closes it, hidden while its exit fade still draws it. */
function shut(dialog: HTMLDialogElement) {
  dialog.close()
  hide(dialog)
}

/** Hides a closed dialog from assistive technology; styles.css stops the
 *  pointer on it. */
function hide(dialog: HTMLDialogElement) {
  dialog.setAttribute('aria-hidden', 'true')
}

/** Undoes `hide` before it shows again. */
function reveal(dialog: HTMLDialogElement) {
  dialog.removeAttribute('aria-hidden')
}
