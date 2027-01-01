import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { cn } from '../../ground/cn.js'
import { ChevronLeftIcon } from '../../glyphs/icons/ChevronLeftIcon.js'
import { ChevronRightIcon } from '../../glyphs/icons/ChevronRightIcon.js'
import { Button } from '../../input/Button.js'
import { Textarea } from '../../input/form.js'
import { IconButton } from '../../input/app/IconButton.js'
import { useShownBusy } from '../../ground/busy.js'

type ChatPaneProps = {
  /** The header's heading, the pane's name and the rail button's name. */
  title: string
  /** The title's heading level; default 2. */
  level?: 2 | 3 | 4
  /** Beside the title: a Chip. */
  meta?: ReactNode
  /** The thread: `ChatMessage` and `ChatBlock`. */
  children: ReactNode
  /** The first three show, as outlined buttons above the composer. */
  suggestions?: readonly string[]
  onSuggest?: (text: string) => void
  /** The composer's text, controlled; `defaultDraft` starts it otherwise. */
  draft?: string
  defaultDraft?: string
  onDraftChange?: (text: string) => void
  /** Enter and the Send button send; Shift+Enter breaks the line. A send
   *  scrolls the thread to its foot. */
  onSend: (text: string) => void
  /** Says, while a reply is due, the words of the working line below the
   *  thread, as "Survey agent is reading your message": a status announces
   *  them at once, and the line, whose row is always held, draws them once
   *  the wait has lasted `--mc-delay-wait` and for at least 500ms. */
  working?: string
  composerLabel?: string
  folded?: boolean
  defaultFolded?: boolean
  onFoldedChange?: (folded: boolean) => void
  className?: string
}

/** Whether an entry just mounted arrives at the thread's foot after the
 *  thread did, and rises: the entries the thread mounts with, and any that
 *  mount above its foot, as earlier history or a remount, are still. */
const Arriving = createContext<((entry: Element) => boolean) | null>(null)

/** The ref an entry's element takes, and `mc-rise` once it arrives. */
function useArrival() {
  const arrives = useContext(Arriving)
  const ref = useRef<HTMLDivElement>(null)
  const [rises, setRises] = useState(false)
  // Before the entry paints, so it rises from its first frame.
  useLayoutEffect(() => {
    if (arrives?.(ref.current!)) setRises(true)
  }, [arrives])
  // Once it has risen, or has no rise to make, it is an anchor again.
  useEffect(() => {
    const el = ref.current
    if (!rises || !el) return
    const done = (event: Event) => {
      if (event.target === el) el.setAttribute('data-risen', '')
    }
    if (getComputedStyle(el).animationName === 'none') {
      el.setAttribute('data-risen', '')
      return
    }
    el.addEventListener('animationend', done)
    el.addEventListener('animationcancel', done)
    return () => {
      el.removeEventListener('animationend', done)
      el.removeEventListener('animationcancel', done)
    }
  }, [rises])
  return [ref, rises && 'mc-rise'] as const
}

/** How far from the foot still counts as reading the newest entry. */
const NEAR = 24
const SUGGESTED = 3

/** A conversation column: thread over composer, folding to a rail. */
export function ChatPane({
  title,
  level = 2,
  meta,
  children,
  suggestions = [],
  onSuggest,
  draft,
  defaultDraft = '',
  onDraftChange,
  onSend,
  working,
  composerLabel = 'Message the agent',
  folded,
  defaultFolded = false,
  onFoldedChange,
  className,
}: ChatPaneProps) {
  const [ownDraft, setOwnDraft] = useState(defaultDraft)
  const [ownFolded, setOwnFolded] = useState(defaultFolded)
  const [unread, setUnread] = useState(false)
  const text = draft ?? ownDraft
  // The line is drawn once the wait has lasted and held its minimum, saying
  // the last words it was given; the status says them at once.
  const shownWorking = useShownBusy(Boolean(working))
  const [saidWorking, setSaidWorking] = useState(working)
  if (working && working !== saidWorking) setSaidWorking(working)
  const isFolded = folded ?? ownFolded
  // Once the fold has changed, what the change mounts fades in: the class
  // sits on those elements from their first render, and a first paint has
  // none.
  const [seenFolded, setSeenFolded] = useState(isFolded)
  const [changed, setChanged] = useState(false)
  if (seenFolded !== isFolded) {
    setSeenFolded(isFolded)
    setChanged(true)
  }
  const fades = changed ? 'mc-chat-arrives' : undefined
  const headingId = useId()
  const thread = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const root = useRef<HTMLElement>(null)
  const following = useRef(true)
  const offset = useRef(0)
  const height = useRef(0)
  const was = useRef(isFolded)
  const own = useRef(false)
  const arriving = useRef(false)
  // The thread's last entry as of its last commit, which an arriving entry
  // follows.
  const foot = useRef<Element | null>(null)
  const arrives = useCallback((entry: Element) => {
    const last = foot.current
    return (
      arriving.current &&
      (last === null ||
        (last.isConnected &&
          !!(
            last.compareDocumentPosition(entry) &
            Node.DOCUMENT_POSITION_FOLLOWING
          )))
    )
  }, [])
  useLayoutEffect(() => {
    foot.current = thread.current?.lastElementChild ?? null
  })
  const bodyId = useId()
  const Heading = `h${level}` as const

  const fold = (next: boolean) => {
    own.current = true
    setOwnFolded(next)
    onFoldedChange?.(next)
  }
  const edit = (next: string) => {
    setOwnDraft(next)
    onDraftChange?.(next)
  }

  useEffect(() => {
    if (was.current === isFolded) return
    was.current = isFolded
    if (!own.current) return
    own.current = false
    if (isFolded) root.current?.querySelector('button')?.focus()
    else composer.current?.focus()
  }, [isFolded])

  // A thread unfolded mounts with its entries, which are still.
  useEffect(() => {
    arriving.current = !isFolded
  }, [isFolded])

  useEffect(() => {
    const el = thread.current
    if (!el) return
    const follow = () => {
      if (following.current) el.scrollTop = el.scrollHeight
    }
    // The foot in view is the reader at the newest entry, whatever moved it.
    const atFoot = () =>
      el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR
    el.scrollTop = following.current ? el.scrollHeight : offset.current
    height.current = el.scrollHeight
    setUnread(false)
    const grown = () => {
      follow()
      const grew = el.scrollHeight > height.current
      height.current = el.scrollHeight
      // Growth out of the reader's sight, wherever in the thread it came
      // from, is said by the pill.
      if (grew && !following.current) setUnread(true)
    }
    // An entry's own growth, as an image or font loading, makes no change
    // the MutationObserver sees.
    const entries = new ResizeObserver(grown)
    const watch = () => {
      for (const child of el.children) entries.observe(child)
    }
    watch()
    const observer = new MutationObserver(() => {
      watch()
      grown()
    })
    observer.observe(el, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
    })
    const resize = new ResizeObserver(() => {
      follow()
      height.current = el.scrollHeight
      if (atFoot()) setUnread(false)
    })
    resize.observe(el)
    return () => {
      observer.disconnect()
      entries.disconnect()
      resize.disconnect()
    }
  }, [isFolded])

  const send = () => {
    if (!text.trim()) return
    // The reader is at the foot from here on, and the next entry is theirs.
    following.current = true
    setUnread(false)
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight
    onSend(text)
    edit('')
  }

  const toNewest = () => {
    const el = thread.current
    if (!el) return
    following.current = true
    el.scrollTop = el.scrollHeight
    setUnread(false)
    el.focus()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      e.key !== 'Enter' ||
      e.shiftKey ||
      e.nativeEvent.isComposing ||
      e.nativeEvent.keyCode === 229
    )
      return
    e.preventDefault()
    send()
  }

  // Folded, the thread unmounts, which frees the app's children; the width
  // lands at once, and the rail button fades in.
  if (isFolded)
    return (
      <section
        ref={root}
        aria-label={title}
        className={cn('mc-chat-pane mc-chat-pane-folded', className)}
      >
        <IconButton
          icon={<ChevronRightIcon />}
          label={title}
          aria-expanded={false}
          className={fades}
          variant="text"
          onClick={() => fold(false)}
        />
      </section>
    )

  return (
    <section
      aria-labelledby={headingId}
      className={cn('mc-chat-pane', className)}
    >
      <header className={cn('mc-chat-header', fades)}>
        <Heading id={headingId} className="mc-chat-title">
          {title}
        </Heading>
        {meta}
        <IconButton
          className="mc-chat-fold"
          icon={<ChevronLeftIcon />}
          label={`Fold ${title}`}
          aria-expanded
          aria-controls={bodyId}
          variant="text"
          onClick={() => fold(true)}
        />
      </header>
      <div id={bodyId} className={cn('mc-chat-body', fades)}>
        <div className="mc-chat-scroller">
          <div
            ref={thread}
            role="log"
            aria-live="polite"
            aria-labelledby={headingId}
            tabIndex={0}
            className="mc-chat-thread"
            onScroll={(e) => {
              const el = e.currentTarget
              // Only a scroll up leaves the foot: a follow's scroll event can
              // land after the thread has shrunk, short of its new foot.
              following.current =
                el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR ||
                (following.current && el.scrollTop >= offset.current)
              offset.current = el.scrollTop
              if (following.current) setUnread(false)
            }}
          >
            <Arriving.Provider value={arrives}>{children}</Arriving.Provider>
          </div>
          {unread && (
            <Button
              variant="text"
              size="compact"
              className="mc-chat-pill"
              onClick={toNewest}
            >
              New message
            </Button>
          )}
        </div>
        <div role="status" aria-live="polite" className="mc-visually-hidden">
          {working}
        </div>
        <p
          className="mc-chat-working"
          data-shown={shownWorking || undefined}
          aria-hidden="true"
        >
          {shownWorking && (
            <>
              <span className="mc-chat-dots">
                <span />
                <span />
                <span />
              </span>
              {saidWorking}
            </>
          )}
        </p>
        <div className="mc-chat-foot">
          {suggestions.length > 0 && (
            <div className="mc-chat-suggestions">
              {suggestions.slice(0, SUGGESTED).map((s, i) => (
                <Button
                  key={i}
                  variant="secondary"
                  size="compact"
                  onClick={() => {
                    onSuggest?.(s)
                    composer.current?.focus()
                  }}
                >
                  {s}
                </Button>
              ))}
            </div>
          )}
          <div className="mc-chat-compose">
            <Textarea
              ref={composer}
              aria-label={composerLabel}
              placeholder={composerLabel}
              rows={2}
              enterKeyHint="send"
              value={text}
              onChange={(e) => edit(e.target.value)}
              onKeyDown={onKeyDown}
            />
            <Button
              onClick={() => {
                send()
                composer.current?.focus()
              }}
            >
              Send
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}

/** One turn of the thread: a member's, at the end on a neutral fill, or the
 *  agent's, plain text. */
export function ChatMessage({
  from,
  children,
}: {
  from: 'member' | 'agent'
  children: ReactNode
}) {
  const [ref, rises] = useArrival()
  return (
    <div ref={ref} className={cn('mc-chat-message', `mc-chat-${from}`, rises)}>
      {children}
    </div>
  )
}

/** Work shown in the thread, full width and ruled, its leading edge the
 *  agent's colour, code's, or the confirmed one. With an `id` it takes focus
 *  from script, as an element the app points the reader to; `label` names it
 *  to assistive technology. */
export function ChatBlock({
  edge,
  title,
  id,
  label,
  children,
}: {
  edge: 'agent' | 'code' | 'confirmed'
  title?: ReactNode
  id?: string
  label?: string
  children: ReactNode
}) {
  const [ref, rises] = useArrival()
  return (
    <div
      ref={ref}
      id={id}
      tabIndex={id === undefined ? undefined : -1}
      role={label === undefined ? undefined : 'group'}
      aria-label={label}
      className={cn('mc-chat-block', `mc-chat-block-${edge}`, rises)}
    >
      {title !== undefined && <p className="mc-chat-block-title">{title}</p>}
      {children}
    </div>
  )
}
