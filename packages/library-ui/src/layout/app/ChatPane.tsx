import {
  useEffect,
  useId,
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

type ChatPaneProps = {
  /** The header's heading, the pane's name and the rail button's name. */
  title: string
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
  /** Enter sends; Shift+Enter breaks the line. */
  onSend: (text: string) => void
  composerLabel?: string
  folded?: boolean
  defaultFolded?: boolean
  onFoldedChange?: (folded: boolean) => void
  className?: string
}

/** How far from the foot still counts as reading the newest entry. */
const NEAR = 24
/** The suggestions shown. */
const SUGGESTED = 3

/** A conversation pane: a header, a thread that follows its newest entry
 *  unless the reader scrolled up, up to three suggestions and a composer
 *  pinned to the foot. It fills its parent's height, `--mc-chat-pane-width`
 *  (400px) wide, and folds to a 48px rail. Folding focuses the rail's button;
 *  unfolding focuses the composer, its draft kept. */
export function ChatPane({
  title,
  meta,
  children,
  suggestions = [],
  onSuggest,
  draft,
  defaultDraft = '',
  onDraftChange,
  onSend,
  composerLabel = 'Message the agent',
  folded,
  defaultFolded = false,
  onFoldedChange,
  className,
}: ChatPaneProps) {
  const [ownDraft, setOwnDraft] = useState(defaultDraft)
  const [ownFolded, setOwnFolded] = useState(defaultFolded)
  const text = draft ?? ownDraft
  const isFolded = folded ?? ownFolded
  const headingId = useId()
  const thread = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const rail = useRef<HTMLDivElement>(null)
  const following = useRef(true)
  const offset = useRef(0)
  const was = useRef(isFolded)

  const fold = (next: boolean) => {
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
    if (isFolded) rail.current?.querySelector('button')?.focus()
    else composer.current?.focus()
  }, [isFolded])

  useEffect(() => {
    const el = thread.current
    if (!el) return
    const follow = () => {
      if (following.current) el.scrollTop = el.scrollHeight
    }
    el.scrollTop = following.current ? el.scrollHeight : offset.current
    const observer = new MutationObserver(follow)
    observer.observe(el, {
      childList: true,
      subtree: true,
      characterData: true,
    })
    return () => observer.disconnect()
  }, [isFolded])

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
    e.preventDefault()
    if (!text.trim()) return
    onSend(text)
    edit('')
  }

  if (isFolded)
    return (
      <section
        aria-label={title}
        className={cn('mc-chat-pane mc-chat-pane-folded', className)}
      >
        <div ref={rail} className="mc-chat-rail">
          <IconButton
            icon={<ChevronRightIcon />}
            label={title}
            variant="text"
            onClick={() => fold(false)}
          />
        </div>
      </section>
    )

  return (
    <section
      aria-labelledby={headingId}
      className={cn('mc-chat-pane', className)}
    >
      <header className="mc-chat-header">
        <h2 id={headingId} className="mc-chat-title">
          {title}
        </h2>
        {meta}
        <IconButton
          className="mc-chat-fold"
          icon={<ChevronLeftIcon />}
          label={`Fold ${title}`}
          variant="text"
          onClick={() => fold(true)}
        />
      </header>
      <div
        ref={thread}
        role="log"
        aria-live="polite"
        aria-labelledby={headingId}
        tabIndex={0}
        className="mc-chat-thread"
        onScroll={(e) => {
          const el = e.currentTarget
          offset.current = el.scrollTop
          following.current =
            el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR
        }}
      >
        {children}
      </div>
      <div className="mc-chat-foot">
        {suggestions.length > 0 && (
          <div className="mc-chat-suggestions">
            {suggestions.slice(0, SUGGESTED).map((s) => (
              <Button
                key={s}
                variant="secondary"
                size="compact"
                onClick={() => onSuggest?.(s)}
              >
                {s}
              </Button>
            ))}
          </div>
        )}
        <Textarea
          ref={composer}
          aria-label={composerLabel}
          placeholder={composerLabel}
          rows={2}
          value={text}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={onKeyDown}
        />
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
  return <div className={`mc-chat-message mc-chat-${from}`}>{children}</div>
}

/** Work shown in the thread, full width and ruled, its leading edge the
 *  agent's colour or code's. */
export function ChatBlock({
  edge,
  title,
  children,
}: {
  edge: 'agent' | 'code'
  title?: ReactNode
  children: ReactNode
}) {
  return (
    <div className={`mc-chat-block mc-chat-block-${edge}`}>
      {title !== undefined && <p className="mc-chat-block-title">{title}</p>}
      {children}
    </div>
  )
}
