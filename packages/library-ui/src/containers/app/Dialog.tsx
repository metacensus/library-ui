import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type DialogHTMLAttributes,
  type MouseEvent,
  type ReactNode,
  type TransitionEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { UNSAFE_PortalProvider } from 'react-aria/PortalProvider'
import { IconButton } from '../../input/app/IconButton.js'
import { Form } from '../../input/form.js'
import { cn } from '../../ground/cn.js'
import { CloseIcon } from '../../glyphs/icons/CloseIcon.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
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

type Naming =
  { title: ReactNode; label?: undefined } | { title?: undefined; label: string }

/** A level of the trail below the root: its breadcrumb text and its content. */
export type DialogLevel = { title: ReactNode; content: ReactNode }

type FormProps = ComponentProps<typeof Form>

type Shared = {
  open: boolean
  /** Called when the dialog closes by Escape, the close control or a press
   *  on the backdrop, never while `busy`, and once a submit's done has
   *  shown; not when `open` goes false. */
  onClose: () => void
  /** Under the title, in the secondary ink; it describes the dialog. */
  description?: ReactNode
  /** The close control's name and tooltip. */
  closeLabel?: string
  /** Whether the header shows a close control; `false` leaves Escape and,
   *  centred, the backdrop as the ways out. */
  closeControl?: boolean
  /** While a step runs: nothing the reader does closes it. `open` going false
   *  still does. Another Dialog opened meanwhile waits, closed, until this is
   *  not busy, and then replaces it. */
  busy?: boolean
  /** The actions, a `FormActions`, pinned under the body, which scrolls
   *  alone above it. */
  footer?: ReactNode
  /** Its widest: `small` 24rem, `medium` 32rem, `large` 48rem; an edge
   *  dialog's `large` is 40rem. */
  size?: 'small' | 'medium' | 'large'
  /** Makes the panel a `Form`, so a `SubmitButton` in the footer submits and
   *  Enter in a field does. A returned promise holds the dialog busy;
   *  resolved, its done shows for 600ms and then `onClose` is called. */
  onSubmit?: FormProps['onSubmit']
  /** As `Form`'s. */
  status?: FormProps['status']
  error?: FormProps['error']
}

type Centred = Omit<
  DialogHTMLAttributes<HTMLDialogElement>,
  'open' | 'title' | 'onClose' | 'onSubmit'
> &
  Shared & {
    /** `center` by default, a bottom sheet below 36rem of viewport; `start`
     *  or `end`, a non-modal panel full height against that edge. */
    side?: 'center'
    /** Whether a press on the backdrop closes it; `false` leaves Escape and
     *  the close control. */
    backdropClose?: boolean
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

type Edge = Shared &
  Naming & {
    side: 'start' | 'end'
    /** On the panel, to size it. */
    className?: string
    children?: ReactNode
  }

type DialogProps = Centred | Edge

/** How long a submit's done shows before the dialog closes, in ms. */
const DONE_FOR = 600

/** A panel with a header holding the title, its description and a close X,
 *  a body that scrolls alone, and a footer for the actions. Centred, it is
 *  focus mode, on the native `<dialog>`: the browser gives the inert
 *  background and the top layer, the overlay stack Escape, and this returns
 *  focus to the opener; it grows in, and below 36rem of viewport it is a
 *  sheet rising from the bottom. Every React Aria panel opened inside it, a
 *  link's preview among them, portals into one layer within it, shown above
 *  it. With `levels` the header is a breadcrumb: deeper content replaces the
 *  shallower, and the breadcrumb and Escape step back. A focus mode opened
 *  inside an open `Dialog` is a level of it, after `levels`, and its `onClose`
 *  is called when stepped back. With `side` `start` or `end` it is a
 *  non-modal panel against that edge, the page behind still live. `open` is
 *  the parent's truth: set it false in `onClose`. A `title` is the visible
 *  heading and names the dialog; without one, `label` does. */
export function Dialog(props: DialogProps) {
  return atEdge(props) ? (
    <EdgeDialog {...props} />
  ) : (
    <Modal {...props} kind="focus" />
  )
}

const atEdge = (props: DialogProps): props is Edge =>
  props.side === 'start' || props.side === 'end'

/** Marks the trail and the levels as part of a panel's layer, so a panel left
 *  open under a level does not hide them. */
const inLayer = { 'data-react-aria-top-layer': true }

type ModalProps = Centred & {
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

/** A submit's own phase, where the caller holds no `status`, and the submit
 *  that sets it; done shows for `DONE_FOR`, then `onClose` is called. */
function useSubmit(
  open: boolean,
  onClose: () => void,
  onSubmit: FormProps['onSubmit'] | undefined,
  status: FormProps['status'] | undefined,
) {
  const [own, setOwn] = useState<'idle' | 'pending' | 'done'>('idle')
  const phase = status ?? own
  const latest = useRef(onClose)
  useEffect(() => {
    latest.current = onClose
  })
  useEffect(() => {
    if (open) setOwn('idle')
  }, [open])
  useEffect(() => {
    if (!open || phase !== 'done') return
    const timer = setTimeout(() => latest.current(), DONE_FOR)
    return () => clearTimeout(timer)
  }, [open, phase])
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
  return { stepping: phase === 'pending' || phase === 'done', submit }
}

/** The header, body and footer, in a `Form` where the dialog submits. */
function Panel({
  submit,
  status,
  error,
  header,
  footer,
  children,
}: {
  submit: FormProps['onSubmit'] | undefined
  status: FormProps['status'] | undefined
  error: FormProps['error'] | undefined
  header: ReactNode
  footer: ReactNode
  children: ReactNode
}) {
  const content = (
    <>
      {header}
      {children}
      {footer != null && <div className="mc-dialog-footer">{footer}</div>}
    </>
  )
  return submit ? (
    <Form
      className="mc-dialog-panel"
      onSubmit={submit}
      status={status}
      error={error}
      doneFor={DONE_FOR * 2}
    >
      {content}
    </Form>
  ) : (
    <div className="mc-dialog-panel">{content}</div>
  )
}

/** Where focus lands as a dialog opens or a level swaps its content: its
 *  heading, focusable until it is left; with no heading, the first control of
 *  the body shown; with neither, the dialog itself. Never the header's X,
 *  whose tooltip would then be the overlay a first Escape closes. */
const settleFocus = (
  dialog: HTMLElement,
  heading: HTMLHeadingElement | null,
) => {
  const target =
    heading ??
    dialog.querySelector<HTMLElement>(
      '.mc-dialog-body:not([hidden]) :is(a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"]))',
    ) ??
    dialog
  if (!target.hasAttribute('tabindex')) {
    target.tabIndex = -1
    target.addEventListener('blur', () => target.removeAttribute('tabindex'), {
      once: true,
    })
  }
  target.focus({ preventScroll: true })
}

/** The close X at the header's end. */
const closeX = (label: string, held: boolean, close: () => void) => (
  <IconButton
    icon={<CloseIcon />}
    label={label}
    variant="text"
    softDisabled={held}
    className="mc-dialog-close"
    onClick={() => {
      if (!held) close()
    }}
  />
)

const describedBy = (
  description: ReactNode,
  id: string,
  own: string | undefined,
) =>
  [description != null ? id : undefined, own].filter(Boolean).join(' ') ||
  undefined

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
  description,
  closeLabel = 'Close',
  closeControl = true,
  backdropClose = true,
  busy: held = false,
  trailLabel = 'Breadcrumb',
  footer,
  size = 'medium',
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- `side` picks the form, and no `<dialog>` attribute takes it
  side: _side,
  onSubmit,
  status,
  error,
  levels,
  onBack,
  page,
  className,
  children,
  ...props
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const layer = useRef<HTMLSpanElement>(null)
  const opener = useRef<Opener | null>(null)
  const showing = useRef(false)
  const pressedOutside = useRef(false)
  const headingId = useId()
  const descriptionId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const id = useId()
  const outer = useOverlayScope()
  const { stepping, submit } = useSubmit(open, onClose, onSubmit, status)
  const busy = held || stepping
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
  // Closed, it fades out still drawn and out of the top layer, so it is inert
  // and hidden until its exit transition ends; reopened, it is neither.
  const [leaving, setLeaving] = useState(false)
  const [was, setWas] = useState(visible)
  // Once a level changes in the shown dialog, each body shown fades in, and
  // the header's trail or heading with it; the one it opens on arrives with
  // it.
  const [stepped, setStepped] = useState(false)
  const [at, setAt] = useState(depth)
  if (was !== visible) {
    setWas(visible)
    if (visible) {
      setLeaving(false)
      setStepped(false)
    }
  }
  if (at !== depth) {
    setAt(depth)
    setStepped(was && visible)
  }
  const idle = () => !ref.current!.getAnimations().length
  // An exit that runs nothing, after a key press or without `overlay`, ends
  // at once.
  useEffect(() => {
    if (idle()) setLeaving(false)
  }, [leaving])
  // The native event's: React leaves `pseudoElement` off a cancel.
  const exited = (e: TransitionEvent<HTMLDialogElement>) => {
    const own = e.target === e.currentTarget && !e.nativeEvent.pseudoElement
    if (own && idle()) setLeaving(false)
  }

  // A level swaps the content under focus, so focus settles in it again.
  // Stepping back from a focus mode opened inside returns focus to what opened
  // it, while that is shown.
  useEffect(() => {
    const dialog = ref.current!
    const left = departed.current?.opener
    departed.current = null
    if (shown.current !== depth && dialog.open) {
      const returned = depth < shown.current && left && returnFocus(left)
      if (!returned) settleFocus(dialog, heading.current)
    }
    shown.current = depth
  }, [depth])

  useEffect(() => {
    const dialog = ref.current!
    if (visible && !dialog.open) {
      opener.current = openedFrom()
      // The dialog takes showModal's focus itself, so the X never holds it and
      // opens its tooltip; settleFocus then places it.
      dialog.setAttribute('autofocus', '')
      const root = document.documentElement
      dialog.toggleAttribute(
        'data-page-fits',
        root.scrollHeight <= root.clientHeight,
      )
      dialog.showModal()
      // Shown after the dialog, so it sits above it in the top layer.
      layer.current!.showPopover()
      showing.current = true
      settleFocus(dialog, heading.current)
    } else if (!visible && dialog.open) {
      dialog.close()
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
    setLeaving(true)
    if (layer.current?.matches(':popover-open')) layer.current.hidePopover()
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
    ref.current!.close()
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

  const header = (title !== undefined || closeControl || depth > 0) && (
    <div
      key={joined.length > 0 ? 'level' : 'root'}
      className="mc-dialog-header"
      {...(joined.length > 0 ? inLayer : {})}
    >
      {depth > 0 ? (
        // Keyed by the level, so each step mounts it again and it fades in.
        <nav key={depth} aria-label={trailLabel} className="mc-dialog-trail">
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
                    className="mc-dialog-title mc-type-title"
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
          <div className="mc-dialog-heading">
            <h2
              ref={heading}
              id={headingId}
              className="mc-dialog-title mc-type-title"
            >
              {title}
            </h2>
            {description != null && (
              <p id={descriptionId} className="mc-dialog-description">
                {description}
              </p>
            )}
          </div>
        )
      )}
      {closeControl && closeX(closeLabel, holds(0), dismiss)}
    </div>
  )

  return (
    <dialog
      {...props}
      ref={ref}
      className={cn('mc-dialog', `mc-dialog-${size}`, className)}
      aria-labelledby={title !== undefined || depth > 0 ? headingId : undefined}
      aria-label={label}
      aria-describedby={describedBy(
        description,
        descriptionId,
        props['aria-describedby'],
      )}
      aria-busy={busy || undefined}
      inert={leaving}
      aria-hidden={leaving || undefined}
      data-stepped={stepped || undefined}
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
        settle(true)
      }}
      onTransitionEnd={exited}
      onTransitionCancel={exited}
      onPointerDown={(e) => (pressedOutside.current = outside(e))}
      onClick={(e) => {
        if (backdropClose && !holds(0) && pressedOutside.current && outside(e))
          dismiss()
        pressedOutside.current = false
      }}
    >
      <UNSAFE_PortalProvider getContainer={() => layer.current}>
        <Panel
          submit={submit}
          status={status}
          error={error}
          header={header}
          footer={footer}
        >
          <OverlayHost value={kind === 'focus' ? host : null}>
            <OverlayScope
              value={kind === 'focus' ? { id, kind: 'focus' } : outer}
            >
              {[children, ...(levels ?? []).map((l) => l.content)].map(
                (body, i) =>
                  (i > 0 || page == null) && (
                    <div
                      key={i}
                      className="mc-dialog-body"
                      hidden={i !== depth}
                    >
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
        </Panel>
      </UNSAFE_PortalProvider>
      <span ref={layer} popover="manual" className="mc-layer" />
    </dialog>
  )
}

const unchanging = () => () => {}

/** The edge form: a non-modal panel against the start or end edge, full
 *  height, rendered into the end of `<body>` once hydrated, so a size
 *  container or a stacking context around it does not place it, and hiding
 *  the corner controls it covers. The page behind stays interactive and
 *  readable. Closed, it slides out, inert, then renders nothing. Focus moves
 *  into it on open, as into every dialog, and returns to what held it when
 *  it closes, or to the trigger of the overlay that did where that has left
 *  the page. */
function EdgeDialog({
  open,
  onClose,
  side,
  title,
  label,
  description,
  closeLabel = 'Close',
  closeControl = true,
  busy: held = false,
  footer,
  size = 'medium',
  onSubmit,
  status,
  error,
  className,
  children,
}: Edge) {
  usePressableStyle()
  const { stepping, submit } = useSubmit(open, onClose, onSubmit, status)
  const busy = held || stepping
  useOverlay('drawer', open, {
    close: () => {
      if (!busy) onClose()
    },
  })
  const mounted = useSyncExternalStore(
    unchanging,
    () => true,
    () => false,
  )
  const titleId = useId()
  const descriptionId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const [panel, setPanel] = useState<HTMLElement | null>(null)
  const node = useRef<HTMLElement | null>(null)
  const opener = useRef<Opener | null>(null)
  const attach = useCallback((el: HTMLElement | null) => {
    node.current = el
    setPanel(el)
  }, [])
  useEffect(() => {
    if (!open) return
    // Effects run again under StrictMode, with focus already on the close
    // control: the opener is only what held focus outside the panel.
    if (!node.current?.contains(document.activeElement))
      opener.current = openedFrom()
    return () => {
      // Focus is still in the panel as it turns inert to slide out.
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
    if (panel && open) settleFocus(panel, heading.current)
  }, [panel, open])
  const [leaving, setLeaving] = useState(false)
  const [was, setWas] = useState(open)
  if (was !== open) {
    setWas(open)
    setLeaving(!open)
  }
  // An exit that runs nothing, after a key press, goes at once.
  useEffect(() => {
    if (leaving && !node.current?.getAnimations().length) setLeaving(false)
  }, [leaving])
  if (!open && !leaving) return null
  const header = (title !== undefined || closeControl) && (
    <div className="mc-dialog-header">
      {title !== undefined && (
        <div className="mc-dialog-heading">
          <h2
            ref={heading}
            id={titleId}
            className="mc-dialog-title mc-type-title"
          >
            {title}
          </h2>
          {description != null && (
            <p id={descriptionId} className="mc-dialog-description">
              {description}
            </p>
          )}
        </div>
      )}
      {closeControl && closeX(closeLabel, busy, onClose)}
    </div>
  )
  const section = (
    <section
      ref={attach}
      role="dialog"
      aria-label={label}
      aria-labelledby={title === undefined ? undefined : titleId}
      aria-describedby={describedBy(description, descriptionId, undefined)}
      aria-busy={busy || undefined}
      className={cn(
        'mc-drawer',
        `mc-drawer-${side}`,
        `mc-dialog-${size}`,
        className,
      )}
      data-exiting={leaving || undefined}
      inert={leaving}
      onAnimationEnd={(e) => {
        if (leaving && e.target === e.currentTarget) setLeaving(false)
      }}
    >
      <Panel
        submit={submit}
        status={status}
        error={error}
        header={header}
        footer={footer}
      >
        <div className="mc-dialog-body">{children}</div>
      </Panel>
    </section>
  )
  return mounted ? createPortal(section, document.body) : section
}
