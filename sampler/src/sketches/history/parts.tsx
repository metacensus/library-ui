// The proposed Attribution, Timeline and CommentThread, sketched, with the
// small When they share. Proposal only: nothing here is exported from library-ui.
import { Button, Field, Label, Textarea } from '@metacensus/library-ui'
import { useId, useState, type ReactNode } from 'react'
import { StatusChip } from '../cards/parts'

// ---------------------------------------------------------------- shared

/** Who did it: a person, or a tool with its version. */
export type Actor = { kind: 'person' | 'tool'; name: string }

export type TimeMode = 'relative' | 'absolute'

const absolute = (d: Date) =>
  d.toLocaleString([], {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

function relative(d: Date) {
  const s = Math.round((Date.now() - d.getTime()) / 1000)
  if (s < 60) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const days = Math.round(h / 24)
  return days === 1 ? 'yesterday' : `${days} days ago`
}

/** A time, in the page's mode, with the other form on hover. */
export function When({ at, mode }: { at: Date; mode: TimeMode }) {
  return (
    <time
      className="hi-when"
      dateTime={at.toISOString()}
      title={mode === 'relative' ? absolute(at) : relative(at)}
    >
      {mode === 'relative' ? relative(at) : absolute(at)}
    </time>
  )
}

/** A person's initials in a circle, or a tool's cog in a square. */
export function Who({ actor }: { actor: Actor }) {
  const initials = actor.name
    .split(/[\s.]+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
  return (
    <span className="hi-who" data-kind={actor.kind} aria-hidden>
      {actor.kind === 'tool' ? '⚙' : initials}
    </span>
  )
}

// ---------------------------------------------------------------- Attribution

const lastIndex = <T,>(xs: T[], f: (x: T) => boolean) => {
  for (let i = xs.length - 1; i >= 0; i--) if (f(xs[i]!)) return i
  return -1
}

/** One thing done to a value: extracted, edited, checked, entered. */
export type Step = { act: string; actor: Actor; at: Date }

/**
 * Where a value came from, as a chain read left to right: who made it, who
 * changed it, who checked it. Tools and people look different. It warns when
 * a person edited a tool's value, and when a check is older than the value.
 */
export function Attribution({
  steps,
  mode,
  lastOnly,
}: {
  steps: Step[]
  mode: TimeMode
  /** Sketch only: the pattern to compare against, the last step alone. */
  lastOnly?: boolean
}) {
  if (lastOnly) {
    const last = steps.at(-1)!
    return (
      <p className="hi-attr">
        <span className="hi-step">
          Last edited by {last.actor.name}, <When at={last.at} mode={mode} />
        </span>
      </p>
    )
  }
  const lastCheck = lastIndex(steps, (s) => s.act === 'checked')
  const lastChange = lastIndex(steps, (s) => s.act !== 'checked')
  const stale = lastCheck >= 0 && lastCheck < lastChange
  const editedTool = steps.some(
    (s, i) =>
      s.actor.kind === 'person' &&
      s.act === 'edited' &&
      steps.slice(0, i).some((t) => t.actor.kind === 'tool'),
  )
  return (
    <div className="hi-attr-wrap">
      <ol className="hi-attr" aria-label="Where this value came from">
        {steps.map((s, i) => (
          <li
            key={i}
            className="hi-step"
            data-kind={s.actor.kind}
            data-stale={(stale && i === lastCheck) || undefined}
          >
            <Who actor={s.actor} />
            <span>
              {s.act} by <span className="hi-name">{s.actor.name}</span>,{' '}
              <When at={s.at} mode={mode} />
            </span>
          </li>
        ))}
      </ol>
      {(editedTool || stale) && (
        <div className="hi-attr-flags">
          {editedTool && (
            <StatusChip tone="neutral">
              A person changed the tool’s value
            </StatusChip>
          )}
          {stale && (
            <StatusChip tone="caution">
              Checked before the last change
            </StatusChip>
          )}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Timeline

export type Event = {
  id: string
  at: Date
  actor: Actor
  /** What happened, after the name: "answered the task". */
  act: string
  detail?: string
  /** A thread this event belongs to, to jump to. */
  thread?: string
}

/**
 * Everything that happened to one record, oldest first, read-only. Tool
 * events are quieter than people's. Conversation stays in its thread; the
 * timeline only says that it happened, and links there.
 */
export function Timeline({
  events,
  mode,
  onShowThread,
}: {
  events: Event[]
  mode: TimeMode
  onShowThread?: (id: string) => void
}) {
  return (
    <ol className="hi-timeline">
      {events.map((e) => (
        <li key={e.id} data-kind={e.actor.kind}>
          <Who actor={e.actor} />
          <div className="hi-event">
            <p>
              <span className="hi-name">{e.actor.name}</span> {e.act}
              {e.thread && onShowThread && (
                <>
                  {' '}
                  <button
                    type="button"
                    className="hi-jump"
                    onClick={() => onShowThread(e.thread!)}
                  >
                    Show the thread
                  </button>
                </>
              )}
            </p>
            {e.detail && <p className="hi-detail">{e.detail}</p>}
            <When at={e.at} mode={mode} />
          </div>
        </li>
      ))}
    </ol>
  )
}

// ---------------------------------------------------------------- CommentThread

export type Comment = { id: string; author: Actor; at: Date; text: string }

export type Thread = {
  id: string
  /** The thing it is about, named: "Severe toxicity, carriers: 46%". */
  about: string
  comments: Comment[]
  resolved?: { by: Actor; at: Date }
}

/**
 * A conversation about one thing, between people. It is open until someone
 * resolves it; resolved, it folds to one line that says who and when.
 */
export function CommentThread({
  thread,
  mode,
  me,
  onReply,
  onResolve,
  onReopen,
  lit,
}: {
  thread: Thread
  mode: TimeMode
  me: Actor
  onReply: (text: string) => void
  onResolve: () => void
  onReopen: () => void
  lit?: boolean
}) {
  const [text, setText] = useState('')
  const [show, setShow] = useState(false)
  const id = useId()
  const open = !thread.resolved
  const list: ReactNode = (
    <ol className="hi-comments">
      {thread.comments.map((c) => (
        <li key={c.id}>
          <Who actor={c.author} />
          <div>
            <p className="hi-comment-head">
              <span className="hi-name">{c.author.name}</span>{' '}
              <When at={c.at} mode={mode} />
            </p>
            <p>{c.text}</p>
          </div>
        </li>
      ))}
    </ol>
  )
  return (
    <section
      id={`thread-${thread.id}`}
      className="hi-thread"
      data-lit={lit || undefined}
      aria-labelledby={`${id}-about`}
    >
      <header className="hi-thread-head">
        <p id={`${id}-about`}>
          On <strong>{thread.about}</strong>
        </p>
        <StatusChip tone={open ? 'progress' : 'positive'}>
          {open
            ? `Open · ${thread.comments.length} ${thread.comments.length === 1 ? 'comment' : 'comments'}`
            : 'Resolved'}
        </StatusChip>
      </header>
      {open ? (
        <>
          {list}
          <form
            className="hi-reply"
            onSubmit={(e) => {
              e.preventDefault()
              if (!text.trim()) return
              onReply(text.trim())
              setText('')
            }}
          >
            <Field>
              <Label>Reply as {me.name}</Label>
              <Textarea
                rows={2}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </Field>
            <div className="hi-reply-actions">
              <Button type="submit" disabled={!text.trim()}>
                Reply
              </Button>
              <Button variant="secondary" onClick={onResolve}>
                Resolve
              </Button>
            </div>
          </form>
        </>
      ) : (
        <>
          <p className="hi-resolved">
            Resolved by {thread.resolved!.by.name},{' '}
            <When at={thread.resolved!.at} mode={mode} />.{' '}
            <button
              type="button"
              className="hi-jump"
              aria-expanded={show}
              onClick={() => setShow(!show)}
            >
              {show ? 'Hide' : 'Show'} {thread.comments.length} comments
            </button>{' '}
            <button type="button" className="hi-jump" onClick={onReopen}>
              Reopen
            </button>
          </p>
          {show && list}
        </>
      )}
    </section>
  )
}
