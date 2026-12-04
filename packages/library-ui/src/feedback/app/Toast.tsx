import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../controls/Button.js'
import { IconButton } from '../../controls/app/IconButton.js'
import { AlertIcon } from '../../foundations/icons/AlertIcon.js'
import { CheckIcon } from '../../foundations/icons/CheckIcon.js'
import { CloseIcon } from '../../foundations/icons/CloseIcon.js'

type ToastInput = {
  /** Replaces the toast already shown with this id, in place. */
  id?: string
  title: string
  body?: string
  tone?: 'info' | 'done' | 'failed'
  /** A shortcut to something reachable in the page; the toast then stays
   *  until it is dismissed, acted on or replaced. */
  action?: { label: string; onAction: () => void }
}

type Shown = ToastInput & { id: string; version: number }

/** How long a toast without an action stays, while nothing pauses it. */
const LIFE = 6000
/** How many toasts show at once; a fourth drops the oldest. */
const MOST = 3

const ToastContext = createContext<{
  show: (input: ToastInput) => string
  dismiss: (id: string) => void
} | null>(null)

/** Raises and dismisses the app's toasts. Throws outside a `ToastProvider`. */
export function useToast() {
  const toast = useContext(ToastContext)
  if (!toast) throw new Error('useToast is called outside a ToastProvider.')
  return toast
}

/** Subscribes to nothing: being in the browser never changes. */
const unchanging = () => () => {}

function onVisibility(listener: () => void) {
  document.addEventListener('visibilitychange', listener)
  return () => document.removeEventListener('visibilitychange', listener)
}

/** One region per app, at the bottom-end corner, portalled into `<body>`,
 *  where `useToast` says events. A hidden polite status region announces each
 *  toast's title and body once; the visible list sits outside it. Showing a
 *  toast never moves focus, and every timer pauses while the pointer is over
 *  the region, focus is inside it or the document is hidden. */
export function ToastProvider({
  label = 'Notifications',
  dismissLabel = 'Dismiss',
  children,
}: {
  label?: string
  dismissLabel?: string
  children?: ReactNode
}) {
  const prefix = useId()
  const [items, setItems] = useState<Shown[]>([])
  const [said, setSaid] = useState<{ count: number; words: string }>()
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const hidden = useSyncExternalStore(
    onVisibility,
    () => document.visibilityState === 'hidden',
    () => false,
  )
  const mounted = useSyncExternalStore(
    unchanging,
    () => true,
    () => false,
  )
  const list = useRef<Shown[]>([])
  const count = useRef(0)
  const region = useRef<HTMLElement>(null)
  const before = useRef<HTMLElement | null>(null)
  const refocus = useRef<string | null>(null)
  const moving = useRef(false)

  /** Sets the list, choosing where focus goes when the toast holding it leaves:
   *  to the next toast, else the one before it, else to what held focus
   *  before the region. */
  const commit = useCallback((next: Shown[]) => {
    const held = document.activeElement?.closest<HTMLElement>('[data-toast]')
    const id = held && region.current?.contains(held) && held.dataset.toast
    if (id && !next.some((t) => t.id === id)) {
      const at = list.current.findIndex((t) => t.id === id)
      const stays = (t: Shown) => next.some((n) => n.id === t.id)
      const after = list.current.slice(at + 1).find(stays)
      const earlier = list.current.slice(0, at).reverse().find(stays)
      refocus.current = (after ?? earlier)?.id ?? ''
    }
    list.current = next
    setItems(next)
  }, [])

  useLayoutEffect(() => {
    if (refocus.current === null) return
    const id = refocus.current
    refocus.current = null
    const next = region.current?.querySelector<HTMLElement>(
      `[data-toast="${CSS.escape(id)}"]`,
    )
    moving.current = true
    ;(next ?? before.current)?.focus()
    moving.current = false
    // A removed element fires no blur, so focus is read where it landed.
    setFocused(!!region.current?.contains(document.activeElement))
  }, [items])

  // A pointer leaves no event on an element removed from under it, so the
  // region is hovered while the pointer is over something inside it.
  useEffect(() => {
    if (!mounted) return
    const over = (e: PointerEvent) =>
      setHovered(!!region.current?.contains(e.target as Node))
    document.addEventListener('pointerover', over)
    return () => document.removeEventListener('pointerover', over)
  }, [mounted])

  const dismiss = useCallback(
    (id: string) => commit(list.current.filter((t) => t.id !== id)),
    [commit],
  )

  const show = useCallback(
    (input: ToastInput) => {
      count.current += 1
      const id = input.id ?? `${prefix}${count.current}`
      const shown = { ...input, id, version: count.current }
      commit(
        list.current.some((t) => t.id === id)
          ? list.current.map((t) => (t.id === id ? shown : t))
          : [...list.current, shown].slice(-MOST),
      )
      setSaid({
        count: count.current,
        words: [input.title, input.body].filter(Boolean).join(' '),
      })
      return id
    },
    [commit, prefix],
  )

  const toast = useMemo(() => ({ show, dismiss }), [show, dismiss])
  const paused = hovered || focused || hidden

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {mounted &&
        createPortal(
          <section
            ref={region}
            className="mc-toasts"
            aria-label={label}
            onPointerLeave={() => setHovered(false)}
            onFocus={(e) => {
              if (!moving.current && !e.currentTarget.contains(e.relatedTarget))
                before.current = e.relatedTarget as HTMLElement | null
              setFocused(true)
            }}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false)
            }}
          >
            <div role="status" className="mc-toasts-said">
              {said && <span key={said.count}>{said.words}</span>}
            </div>
            {/* WebKit takes a list whose items draw no marker for no list. */}
            <ol role="list" className="mc-toast-list">
              {items.map((t) => (
                <Toast
                  key={t.id}
                  toast={t}
                  paused={paused}
                  dismissLabel={dismissLabel}
                  onLeave={() => dismiss(t.id)}
                />
              ))}
            </ol>
          </section>,
          document.body,
        )}
    </ToastContext.Provider>
  )
}

function Toast({
  toast,
  paused,
  dismissLabel,
  onLeave,
}: {
  toast: Shown
  paused: boolean
  dismissLabel: string
  onLeave: () => void
}) {
  const { id, version, title, body, tone = 'info', action } = toast
  const leave = useRef(onLeave)
  useLayoutEffect(() => {
    leave.current = onLeave
  })
  // What is left of this version's life, kept across pauses.
  const life = useRef({ version, left: LIFE })

  useEffect(() => {
    if (action || paused) return
    if (life.current.version !== version) life.current = { version, left: LIFE }
    const start = Date.now()
    const timer = setTimeout(() => leave.current(), life.current.left)
    return () => {
      clearTimeout(timer)
      life.current.left -= Date.now() - start
    }
  }, [action, paused, version])

  return (
    <li data-toast={id} tabIndex={-1} className={`mc-toast mc-toast-${tone}`}>
      {tone === 'done' && <CheckIcon />}
      {tone === 'failed' && <AlertIcon />}
      <div className="mc-toast-words">
        <p className="mc-toast-title">{title}</p>
        {body && <p>{body}</p>}
      </div>
      {action && (
        <Button
          variant="secondary"
          // It leaves first, so an action that shows a toast with its id
          // replaces nothing and is not dismissed with it.
          onClick={() => {
            onLeave()
            action.onAction()
          }}
        >
          {action.label}
        </Button>
      )}
      <IconButton
        icon={<CloseIcon />}
        label={dismissLabel}
        variant="text"
        onClick={onLeave}
      />
    </li>
  )
}
