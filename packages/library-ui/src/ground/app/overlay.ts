import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'

/** What an Escape can dismiss. A `tooltip`, `popover`, `drawer` and `focus`
 *  (a Dialog, whose deeper content, a focus mode opened inside it, is a
 *  breadcrumb level within it) is open one at a time. A `confirm` (a
 *  ConfirmDialog) is open one at a time and stacks over a Dialog without
 *  closing it. A `field` is what Escape settles in place, such as a Combobox's
 *  list or a SearchInput's text, and stacks above what holds it. */
export type OverlayKind =
  'tooltip' | 'popover' | 'drawer' | 'focus' | 'confirm' | 'field'

type Entry = {
  kind: OverlayKind
  /** What a nested overlay names as its `Scope`. */
  id?: string
  /** The `id` of the overlay this one opened inside, which it leaves open. */
  parent?: string
  /** Absent where the overlay closes itself on Escape, as a native dialog. */
  /** `replaced` is true when another overlay of its kind opens, which closes
   *  it whole rather than stepping it back. */
  close?: (replaced?: boolean) => void
  trigger?: RefObject<HTMLElement | null>
  /** The element the overlay shows its content in, where it has one. */
  panel?: RefObject<HTMLElement | null>
}

/** The overlay an element sits in: `popover` for a `Popover` or a `DataTable`
 *  header's panel, and `focus` for the focus mode a nested one opens instead. A
 *  `Popover` or `Menu` in a `popover` scope opens focus mode; any other
 *  overlay opened in a scope stacks above it. */
type Scope = { id: string; kind: 'popover' | 'focus' } | null
const ScopeContext = createContext<Scope>(null)
export const OverlayScope = ScopeContext.Provider
export const useOverlayScope = () => useContext(ScopeContext)

/** A focus mode opened inside a Dialog, a level of that Dialog's trail. */
export type Level = {
  /** Its crumb and heading. */
  title: ReactNode
  /** Whether stepping back past it is held. */
  busy: boolean
  /** Called when the Dialog steps back past it. */
  onClose: () => void
  /** Receives the element the Dialog mounts the level's content in. */
  mount: (body: HTMLDivElement | null) => void
  /** What held focus when the level opened, which stepping back returns to. */
  opener: Opener
}

/** What a focus mode holds of the level it joined. */
export type Joined = {
  update: (level: Level) => void
  leave: () => void
  /** Steps the Dialog back past this level. */
  back: () => void
}

/** The open Dialog a focus mode inside it joins, named by its `id`. A
 *  `ConfirmDialog` has none. */
export type Host = { id: string; join: (level: Level) => Joined }
const HostContext = createContext<Host | null>(null)
export const OverlayHost = HostContext.Provider
export const useOverlayHost = () => useContext(HostContext)

const stack: Entry[] = []

/** What opened an overlay: the element that held focus, and the trigger of the
 *  overlay that element sat in, which is where focus goes once the element
 *  has left the page. */
export type Opener = { el: Element | null; fallback: HTMLElement | null }

let last: Opener | null = null

const sitsIn = (el: Element | null) =>
  [...stack].reverse().find((e) => e.panel?.current?.contains(el))?.trigger
    ?.current ?? null

const track = (e: FocusEvent) => {
  last = {
    el: e.target instanceof Element ? e.target : null,
    fallback: sitsIn(e.target as Element),
  }
}

/** Focus that moved into a panel as it opened came before its entry did. */
const settled = () => {
  const el = document.activeElement
  const fallback = sitsIn(el)
  if (fallback) last = { el, fallback }
}

/** What holds focus, for an overlay about to open to return it to. The
 *  fallback is the trigger of the overlay the element sat in when it took
 *  focus, which has since closed, and where focus has fallen to `<body>`, as
 *  when a popover's panel unmounted under it, the last element that held it
 *  stands in. */
export function openedFrom(): Opener {
  const el = document.activeElement
  if (last && (el === document.body || el === last.el)) return last
  return { el, fallback: sitsIn(el) }
}

/** Focuses the opener, or else its fallback, where it is connected and shown.
 *  Returns whether either took focus. */
export function returnFocus({ el, fallback }: Opener) {
  // A panel closing keeps its content on the page until its exit ends, so an
  // element in a closed overlay is not where focus returns.
  const closed = fallback && !stack.some((e) => e.trigger?.current === fallback)
  for (const to of [closed ? null : el, fallback])
    if (
      to instanceof HTMLElement &&
      to !== document.body &&
      to.isConnected &&
      to.checkVisibility()
    ) {
      to.focus({ preventScroll: true })
      return true
    }
  return false
}

/** The kinds a newly opened overlay closes: each its own, and a Dialog also a
 *  ConfirmDialog, which a ConfirmDialog opened over it does not close. */
const replaces: Partial<Record<OverlayKind, OverlayKind[]>> = {
  tooltip: ['tooltip'],
  popover: ['popover'],
  drawer: ['drawer'],
  focus: ['focus', 'confirm'],
  confirm: ['confirm'],
}

// First in the capture phase, so the topmost overlay is the only one the key
// reaches. A key that ends an IME composition is the IME's.
const escape = (e: KeyboardEvent) => {
  const top = stack.at(-1)
  if (e.key !== 'Escape' || e.isComposing || e.keyCode === 229 || !top?.close)
    return
  e.preventDefault()
  e.stopPropagation()
  top.close()
  top.trigger?.current?.focus({ preventScroll: true })
}

/** Closes every overlay opened inside the one named `id`, deepest first, as a
 *  replaced one is closed: a Dialog that closes takes them with it. */
export function closeWithin(id: string) {
  const inside = (e: Entry) => {
    for (let p = e.parent; p; p = stack.find((o) => o.id === p)?.parent)
      if (p === id) return true
    return false
  }
  for (const e of [...stack].reverse()) if (inside(e)) e.close?.(true)
}

/** Holds an overlay in the one stack while `open`. Escape closes the topmost
 *  by `close` and returns focus to `trigger`; opening an overlay of a kind
 *  that is open one at a time closes the one before it. */
export function useOverlay(
  kind: OverlayKind,
  open: boolean,
  {
    close,
    trigger,
    panel,
    id,
  }: Pick<Entry, 'close' | 'trigger' | 'panel' | 'id'> = {},
) {
  const parent = useOverlayScope()?.id
  const latest = useRef({ close, trigger })
  useEffect(() => {
    latest.current = { close, trigger }
  })
  const closes = close !== undefined
  useEffect(() => {
    if (!open) return
    const entry: Entry = {
      kind,
      id,
      parent,
      close: closes
        ? (replaced) => latest.current.close?.(replaced)
        : undefined,
      get trigger() {
        return latest.current.trigger
      },
      panel,
    }
    // Closing the overlay one sits in would take the one opening with it.
    const within = new Set<string>()
    for (let p = parent; p; p = stack.find((e) => e.id === p)?.parent)
      within.add(p)
    if (replaces[kind])
      for (const other of [...stack])
        if (
          replaces[kind]!.includes(other.kind) &&
          !(other.id && within.has(other.id))
        )
          other.close?.(true)
    if (stack.length === 0) {
      document.addEventListener('keydown', escape, true)
      document.addEventListener('focusin', track, true)
    }
    stack.push(entry)
    settled()
    return () => {
      stack.splice(stack.indexOf(entry), 1)
      if (stack.length === 0) {
        document.removeEventListener('keydown', escape, true)
        document.removeEventListener('focusin', track, true)
        // An overlay opening from this one's content fills the stack again
        // within the same flush, and reads it.
        queueMicrotask(() => {
          if (stack.length === 0) last = null
        })
      }
    }
  }, [kind, open, closes, id, parent])
}

/** The open state of a React Aria trigger, held in the stack: spread it on
 *  `DialogTrigger`, `MenuTrigger` or `TooltipTrigger`. */
export function useOverlayState(
  kind: OverlayKind,
  id?: string,
  refs?: Pick<Entry, 'trigger' | 'panel'>,
) {
  const [isOpen, onOpenChange] = useState(false)
  useOverlay(kind, isOpen, { close: () => onOpenChange(false), id, ...refs })
  return { isOpen, onOpenChange }
}
