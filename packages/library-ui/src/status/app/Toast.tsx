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
  type CSSProperties,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../input/Button.js'
import { IconButton } from '../../input/app/IconButton.js'
import { CloseIcon } from '../../glyphs/icons/CloseIcon.js'
import { ProgressIcon } from '../../glyphs/icons/ProgressIcon.js'
import { Swap } from '../../motion/Swap.js'
import { TONE_GLYPH } from '../toneGlyph.js'
import { delayWait } from '../../ground/busy.js'

export type ToastInput = {
  /** Replaces the toast already shown with this id, in place. */
  id?: string
  title: string
  body?: string
  /** `busy` is a step under way: a spinner, and it stays until replaced or
   *  dismissed, as `promise` replaces it. `problem` is for a failure that
   *  needs nothing more of the reader. One that needs action is never a
   *  toast: it stays beside what it concerns, as an `ErrorState` or a
   *  problem `Notice`, until it is resolved. */
  tone?: 'info' | 'busy' | 'positive' | 'problem'
  /** A shortcut to something reachable in the page; the toast then stays
   *  until it is dismissed, acted on or replaced. */
  action?: { label: string; onAction: () => void }
}

/** What a settled step's toast says: its title, or its words. */
type Said = string | Omit<ToastInput, 'id' | 'tone'>

type Shown = ToastInput & {
  id: string
  version: number
  /** Its place among the toasts shown in the same tick, which stagger in. */
  order: number
  leaving?: boolean
}

/** How long a toast without an action stays, while nothing pauses it: a
 *  second per three words of its title and body, never under 4 seconds. */
const lifeOf = (words: string) =>
  Math.max(4000, (words.split(/\s+/).filter(Boolean).length * 1000) / 3)
/** How many toasts show at once; a fourth drops the oldest. */
const MOST = 3
/** How long a busy toast, once shown, holds before its result replaces it. */
const HOLD = 500

const words = (said: Said) =>
  typeof said === 'string' ? { title: said } : said

type Toasts = {
  show: (input: ToastInput) => string
  dismiss: (id: string) => void
  /** Shows `busy` once `promise` has run past `--mc-delay-wait`, for at
   *  least 500 ms, then replaces it in place with `done` or `failed`, so a
   *  busy toast always ends; one that settles sooner shows only its result.
   *  Returns `promise`. */
  promise: <T>(
    promise: Promise<T>,
    said: { busy: Said; done: Said; failed: Said },
  ) => Promise<T>
}

const ToastContext = createContext<Toasts | null>(null)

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

/** One region per app at the bottom-end corner, portalled into `<body>`,
 *  where `useToast` says events. The toasts stack in one place, the newest
 *  nearest the corner: on a fine pointer the older ones sit just behind it,
 *  smaller, until the pointer or focus enters the region and spreads them
 *  out; on touch they are always spread. A toast rises in from the edge,
 *  those shown together one after another, and fades back toward it as it
 *  leaves. A hidden polite status region announces each toast's title and
 *  body once; the visible list sits outside it. Showing a toast never moves
 *  focus, and every timer pauses while the pointer is over the region,
 *  focus is inside it or the document is hidden. */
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
  const [said, setSaid] = useState<{
    id: string
    count: number
    words: string
  }>()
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
  /** How many toasts this tick has shown, so they stagger in. */
  const tick = useRef(0)
  const region = useRef<HTMLElement>(null)
  const before = useRef<HTMLElement | null>(null)
  /** The toast focus was in when the list last changed, and the list then. */
  const held = useRef<{ id: string; list: Shown[] } | null>(null)
  const moving = useRef(false)
  /** Each toast's height as laid out, by id, from which the stack places them. */
  const [heights, setHeights] = useState<Record<string, number>>({})

  /** Sets the list, noting the toast focus is in, so the effect below can
   *  tell where focus goes if that toast, or the control holding it, leaves. */
  const commit = useCallback((next: Shown[]) => {
    const toast = document.activeElement?.closest<HTMLElement>('[data-toast]')
    if (!held.current && toast && region.current?.contains(toast))
      held.current = { id: toast.dataset.toast!, list: list.current }
    list.current = next
    setItems(next)
    setSaid((said) =>
      said && next.some((t) => t.id === said.id && !t.leaving)
        ? said
        : undefined,
    )
  }, [])

  // Focus lost with what held it goes to that toast if it is still listed,
  // else to the toast after it, else to what held focus before the region.
  // Focus the app moved elsewhere stays where it is.
  useLayoutEffect(() => {
    if (!held.current) return
    const { id, list: then } = held.current
    held.current = null
    const active = document.activeElement
    if (
      !active ||
      active === document.body ||
      active.closest('[data-leaving]')
    ) {
      const listed = (id?: string) =>
        id === undefined
          ? null
          : region.current?.querySelector<HTMLElement>(
              `[data-toast="${CSS.escape(id)}"]:not([data-leaving])`,
            )
      const at = then.findIndex((t) => t.id === id)
      const after = then.slice(at + 1).find((t) => listed(t.id))
      moving.current = true
      ;(listed(id) ?? listed(after?.id) ?? before.current)?.focus()
      moving.current = false
    }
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

  /** Takes a toast off the list at once. */
  const remove = useCallback(
    (id: string) => {
      commit(list.current.filter((t) => t.id !== id))
      setHeights((was) =>
        Object.fromEntries(Object.entries(was).filter(([key]) => key !== id)),
      )
    },
    [commit],
  )

  /** Starts a toast's exit; it is removed once it has faded. */
  const dismiss = useCallback(
    (id: string) =>
      commit(
        list.current.map((t) => (t.id === id ? { ...t, leaving: true } : t)),
      ),
    [commit],
  )

  const show = useCallback(
    (input: ToastInput) => {
      count.current += 1
      const id = input.id ?? `${prefix}${count.current}`
      const was = list.current.find((t) => t.id === id && !t.leaving)
      if (!was && tick.current++ === 0) queueMicrotask(() => (tick.current = 0))
      const shown: Shown = {
        ...input,
        id,
        version: count.current,
        order: was?.order ?? tick.current - 1,
      }
      const next = was
        ? list.current.map((t) => (t.id === id ? shown : t))
        : [...list.current.filter((t) => t.id !== id), shown]
      // Past the most, the oldest that are not already leaving leave.
      let over = next.filter((t) => !t.leaving).length - MOST
      commit(
        next.map((t) =>
          over > 0 && !t.leaving && over-- ? { ...t, leaving: true } : t,
        ),
      )
      setSaid({
        id,
        count: count.current,
        words: [input.title, input.body].filter(Boolean).join(' '),
      })
      return id
    },
    [commit, prefix],
  )

  const promise = useCallback(
    <T,>(
      running: Promise<T>,
      { busy, done, failed }: { busy: Said; done: Said; failed: Said },
    ) => {
      // Once shown, the busy toast holds `HOLD` ms, so it never blinks.
      let shown: { id: string; at: number } | undefined
      const timer = setTimeout(() => {
        shown = { id: show({ ...words(busy), tone: 'busy' }), at: Date.now() }
      }, delayWait())
      const settle = (said: Said, tone: 'positive' | 'problem') => () => {
        clearTimeout(timer)
        setTimeout(
          () => show({ ...words(said), id: shown?.id, tone }),
          shown ? shown.at + HOLD - Date.now() : 0,
        )
      }
      running.then(settle(done, 'positive'), settle(failed, 'problem'))
      return running
    },
    [show],
  )

  const toast = useMemo(
    () => ({ show, dismiss, promise }),
    [show, dismiss, promise],
  )
  const paused = hovered || focused || hidden

  const measure = useCallback(
    (id: string, height: number) =>
      setHeights((was) =>
        was[id] === height ? was : { ...was, [id]: height },
      ),
    [],
  )

  // Each toast's place: the heights of the toasts newer than it, and how
  // many there are.
  let offset = 0
  const places = new Map<string, { depth: number; offset: number }>()
  for (let i = items.length - 1, depth = 0; i >= 0; i--, depth++) {
    const t = items[i]!
    places.set(t.id, { depth, offset })
    offset += heights[t.id] ?? 0
  }
  const front = items.at(-1)

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {mounted &&
        createPortal(
          <section
            ref={region}
            className="mc-toasts"
            aria-label={label}
            data-expanded={hovered || focused || undefined}
            style={
              {
                '--mc-front':
                  front && heights[front.id]
                    ? `${heights[front.id]}px`
                    : undefined,
              } as CSSProperties
            }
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
            <div role="status" className="mc-visually-hidden">
              {said && <span key={said.count}>{said.words}</span>}
            </div>
            {/* WebKit takes a list whose items draw no marker for no list. */}
            <ol role="list" className="mc-toast-list">
              {items.map((t) => (
                <Toast
                  key={t.id}
                  toast={t}
                  place={places.get(t.id)!}
                  paused={paused}
                  dismissLabel={dismissLabel}
                  onDismiss={() => dismiss(t.id)}
                  onGone={() => remove(t.id)}
                  onMeasure={(height) => measure(t.id, height)}
                />
              ))}
            </ol>
          </section>,
          document.body,
        )}
    </ToastContext.Provider>
  )
}

const GLYPH = {
  info: <TONE_GLYPH.info />,
  busy: <ProgressIcon className="mc-toast-spin" />,
  positive: <TONE_GLYPH.positive />,
  problem: <TONE_GLYPH.problem />,
}

function Toast({
  toast,
  place,
  paused,
  dismissLabel,
  onDismiss,
  onGone,
  onMeasure,
}: {
  toast: Shown
  place: { depth: number; offset: number }
  paused: boolean
  dismissLabel: string
  onDismiss: () => void
  onGone: () => void
  onMeasure: (height: number) => void
}) {
  const { id, version, title, body, tone = 'info', action, leaving } = toast
  const self = useRef<HTMLLIElement>(null)
  const latest = useRef({ onDismiss, onGone, onMeasure })
  useLayoutEffect(() => {
    latest.current = { onDismiss, onGone, onMeasure }
  })
  const full = lifeOf(`${title} ${body ?? ''}`)
  // What is left of this version's life, kept across pauses.
  const life = useRef({ version, left: full })

  useEffect(() => {
    if (action || paused || leaving || tone === 'busy') return
    if (life.current.version !== version) life.current = { version, left: full }
    const start = Date.now()
    const timer = setTimeout(
      () => latest.current.onDismiss(),
      life.current.left,
    )
    return () => {
      clearTimeout(timer)
      life.current.left -= Date.now() - start
    }
  }, [action, paused, leaving, tone, version, full])

  // Its whole height, which places the toasts older than it: its row's,
  // which a collapsed stack does not clip, and its own padding and border.
  useLayoutEffect(() => {
    const li = self.current!
    const row = li.firstElementChild as HTMLElement
    const observer = new ResizeObserver(() => {
      const style = getComputedStyle(li)
      const edges = [
        'paddingBlockStart',
        'paddingBlockEnd',
        'borderBlockStartWidth',
        'borderBlockEndWidth',
      ] as const
      latest.current.onMeasure(
        edges.reduce(
          (sum, edge) => sum + parseFloat(style[edge]),
          row.offsetHeight,
        ),
      )
    })
    observer.observe(row)
    return () => observer.disconnect()
  }, [])

  // A leaving toast whose fade runs nothing, as none does after a key, goes
  // at once.
  useEffect(() => {
    if (!leaving) return
    const frame = requestAnimationFrame(() => {
      if (self.current?.getAnimations().length === 0) latest.current.onGone()
    })
    return () => cancelAnimationFrame(frame)
  }, [leaving])

  return (
    <li
      ref={self}
      data-toast={id}
      data-leaving={leaving || undefined}
      data-behind={place.depth > 0 || undefined}
      inert={leaving}
      tabIndex={-1}
      className={`mc-toast mc-toast-${tone}`}
      style={
        {
          '--mc-depth': place.depth,
          '--mc-offset': `${place.offset}px`,
          '--mc-i': toast.order,
        } as CSSProperties
      }
      onAnimationEnd={(event) => {
        if (leaving && event.target === event.currentTarget)
          latest.current.onGone()
      }}
    >
      <div className="mc-toast-row">
        <Swap value={tone} effect="blur" className="mc-toast-glyph">
          {GLYPH[tone]}
        </Swap>
        <Swap value={version} className="mc-toast-words">
          <span className="mc-toast-title">{title}</span>
          {body && <span className="mc-toast-body">{body}</span>}
        </Swap>
        {action && (
          <Button
            variant="secondary"
            size="compact"
            // It leaves first, so an action that shows a toast with its id
            // replaces nothing and is not dismissed with it.
            onClick={() => {
              onDismiss()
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
          onClick={onDismiss}
        />
      </div>
    </li>
  )
}
