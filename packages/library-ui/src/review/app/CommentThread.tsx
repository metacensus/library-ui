import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { Button } from '../../input/Button.js'
import { Field, Label, Textarea } from '../../input/form.js'
import { StatusChip } from '../../status/StatusChip.js'
import { StatusLine } from '../../status/StatusLine.js'
import { Card } from '../../containers/Card.js'
import { Swap } from '../../motion/Swap.js'
import { useShownBusy } from '../../ground/busy.js'
import { HistoryList } from '../history.js'
import {
  ActorName,
  When,
  byTime,
  type ActorProps,
  type Instant,
  type PersonActor,
} from '../actor.js'

export type ThreadComment = {
  id: string
  author: PersonActor
  at: Instant
  body: ReactNode
}

type CommentThreadProps = Omit<ActorProps, 'toolLabel'> & {
  about: ReactNode
  level: 2 | 3 | 4 | 5 | 6
  comments: ThreadComment[]
  resolved?: { by: PersonActor; at: Instant }
  /** Unfolds a resolved thread at first; an open one is unfolded. */
  defaultOpen?: boolean
  onResolve?: () => void | Promise<void>
  onReopen?: () => void | Promise<void>
  id?: string
  openLabel?: string
  resolvedLabel?: string
  replyLabel?: string
  resolveLabel?: string
  replyAndResolveLabel?: string
  reopenLabel?: string
  yourReplyLabel?: string
  emptyReplyLabel?: string
  retryLabel?: string
  sendingLabel?: string
  sentLabel?: string
  notSentLabel?: string
  resolvingLabel?: string
  notResolvedLabel?: string
  /** The head's count: '2 comments'. */
  countLabel?: (count: number) => string
  lastByLabel?: string
  resolvedByLabel?: string
  /** In place of the time of the reply being sent. */
  sendingRowLabel?: string
} & (
    | { onReply?: undefined; me?: undefined }
    | { onReply: (text: string) => void | Promise<void>; me: PersonActor }
  )

type Act = 'reply' | 'resolve' | 'reopen'

export function CommentThread({
  about,
  level,
  comments,
  resolved,
  defaultOpen,
  onResolve,
  onReopen,
  onReply,
  me,
  id,
  now,
  timeZone,
  openLabel = 'Open',
  resolvedLabel = 'Resolved',
  replyLabel = 'Reply',
  resolveLabel = 'Resolve',
  replyAndResolveLabel = 'Reply and resolve',
  reopenLabel = 'Reopen',
  yourReplyLabel = 'Your reply',
  emptyReplyLabel = 'Write a reply first.',
  retryLabel = 'Try again',
  sendingLabel = 'Sending your reply',
  sentLabel = 'Reply sent',
  notSentLabel = 'Not sent. Your reply is still here.',
  resolvingLabel = 'Resolving the thread',
  notResolvedLabel = 'Not resolved. The thread is still open.',
  countLabel = (n) => (n === 1 ? '1 comment' : `${n} comments`),
  lastByLabel = 'last by',
  resolvedByLabel = 'resolved by',
  sendingRowLabel = 'Sending',
}: CommentThreadProps) {
  const [text, setText] = useState('')
  const [empty, setEmpty] = useState(false)
  // `by`, the button whose press began the act, which is busy while it runs.
  const [state, setState] = useState<{
    act: Act
    is: 'idle' | 'busy' | 'done' | 'failed'
    by: Act
  }>({ act: 'reply', is: 'idle', by: 'reply' })
  const pending = useRef(false)
  const retry = useRef<'reply' | 'replyAndResolve' | 'resolve'>('reply')
  const focusNext = useRef<'summary' | 'reply'>(undefined)
  const root = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const sentText = useRef('')
  const formId = useId()
  const isResolved = resolved !== undefined
  // Open while the thread is; resolving folds it, and reopening unfolds it.
  const [open, setOpen] = useState(!isResolved || !!defaultOpen)
  const [wasResolved, setWasResolved] = useState(isResolved)
  if (wasResolved !== isResolved) {
    setWasResolved(isResolved)
    setOpen(!isResolved)
  }

  useEffect(() => {
    if (focusNext.current === (isResolved ? 'summary' : 'reply')) {
      focusNext.current = undefined
      ;(isResolved
        ? root.current?.querySelector('summary')
        : box.current
      )?.focus()
    }
  }, [isResolved])

  const run = async (
    act: Act,
    by: Act,
    call: () => void | Promise<void>,
    focus?: 'summary' | 'reply',
  ) => {
    pending.current = true
    focusNext.current = focus
    setState({ act, is: 'busy', by })
    try {
      await call()
      // eslint-disable-next-line no-restricted-syntax -- the failure shows as the thread's failed state
    } catch {
      focusNext.current = undefined
      setState({ act, is: 'failed', by })
      return false
    } finally {
      pending.current = false
    }
    setState({ act, is: 'done', by })
    return true
  }

  const resolve = async () => {
    if (!onResolve || pending.current) return
    retry.current = 'resolve'
    await run('resolve', 'resolve', onResolve, 'summary')
  }

  const reply = async (andResolve: boolean) => {
    if (!onReply || pending.current) return
    if (!text.trim()) {
      setEmpty(true)
      box.current?.focus()
      return
    }
    const sent = text
    sentText.current = sent
    retry.current = andResolve ? 'replyAndResolve' : 'reply'
    if (
      !(await run('reply', andResolve ? 'resolve' : 'reply', () =>
        onReply(sent),
      ))
    )
      return
    setText((current) => (current === sent ? '' : current))
    if (andResolve) await resolve()
  }

  const reopen = () =>
    onReopen && !pending.current && run('reopen', 'reopen', onReopen, 'reply')

  const line =
    state.act === 'reopen' || (state.act === 'resolve' && state.is === 'done')
      ? 'idle'
      : state.is
  const words = {
    reply: { busy: sendingLabel, done: sentLabel, failed: notSentLabel },
    resolve: { busy: resolvingLabel, done: '', failed: notResolvedLabel },
    reopen: { busy: '', done: '', failed: '' },
  }[state.act]

  // Comments are chronological and never reorder: a new one rises at the
  // end, and the sent reply takes its pending row's place, so nothing flies.
  const sorted = [...comments].sort(byTime)
  const last = sorted.at(-1)
  // The reply waiting at the list's end shows once the send has lasted; it is
  // held no longer than the send, since the sent one replaces it.
  const replying = state.act === 'reply' && state.is === 'busy'
  const shownReplying = useShownBusy(replying, { min: 0 }) && replying
  const sending =
    shownReplying && me
      ? { actor: me, detail: sentText.current, label: sendingRowLabel }
      : undefined
  const typed = text.trim() !== ''
  const busy = (by: Act) =>
    (state.is === 'busy' && state.by === by) || undefined

  return (
    <div id={id} ref={root} className="mc-comment-thread">
      <Card
        collapsible
        open={open}
        onOpenChange={setOpen}
        title={about}
        level={level}
        status={
          <Swap value={isResolved ? 'resolved' : 'open'} effect="blur">
            {resolved ? (
              <StatusChip tone="positive">{resolvedLabel}</StatusChip>
            ) : (
              <StatusChip tone="progress">{openLabel}</StatusChip>
            )}
          </Swap>
        }
        meta={
          <>
            {countLabel(comments.length)}
            {resolved ? (
              <>
                {' · '}
                {resolvedByLabel} <ActorName actor={resolved.by} />,{' '}
                <When at={resolved.at} now={now} timeZone={timeZone} />
              </>
            ) : (
              last && (
                <>
                  {' · '}
                  {lastByLabel} <ActorName actor={last.author} />,{' '}
                  <When at={last.at} now={now} timeZone={timeZone} />
                </>
              )
            )}
          </>
        }
        foldedSummary={
          // Only while folded, so the open thread says its last word once.
          !open &&
          last && <span className="mc-comment-thread-last">{last.body}</span>
        }
        secondaryActions={
          resolved
            ? onReopen && (
                <Button
                  variant="secondary"
                  aria-busy={busy('reopen')}
                  onClick={reopen}
                >
                  {reopenLabel}
                </Button>
              )
            : onResolve && (
                <Button
                  variant="secondary"
                  aria-busy={busy('resolve')}
                  onClick={() => (typed ? reply(true) : resolve())}
                >
                  <Swap
                    value={typed ? 'both' : 'resolve'}
                    effect="fade"
                    reserve={[resolveLabel, replyAndResolveLabel]}
                  >
                    {typed ? replyAndResolveLabel : resolveLabel}
                  </Swap>
                </Button>
              )
        }
        actionStatus={
          !resolved &&
          onReply && (
            <StatusLine
              state={line}
              fix={
                <Button
                  variant="secondary"
                  onClick={() =>
                    retry.current === 'resolve'
                      ? resolve()
                      : reply(retry.current === 'replyAndResolve')
                  }
                >
                  {retryLabel}
                </Button>
              }
            >
              {line === 'idle' ? `You reply as ${me.name}` : words[line]}
            </StatusLine>
          )
        }
        action={
          !resolved &&
          onReply && (
            <Button type="submit" form={formId} aria-busy={busy('reply')}>
              {replyLabel}
            </Button>
          )
        }
      >
        <HistoryList
          rows={sorted.map((c) => ({
            id: c.id,
            at: c.at,
            actor: c.author,
            detail: <div className="mc-comment-thread-body">{c.body}</div>,
          }))}
          pending={sending}
          now={now}
          timeZone={timeZone}
          className="mc-comment-thread-comments"
        />
        {!resolved && onReply && (
          <form
            id={formId}
            noValidate
            className="mc-comment-thread-reply"
            aria-busy={state.is === 'busy'}
            onSubmit={(event: FormEvent) => {
              event.preventDefault()
              void reply(false)
            }}
          >
            <Field error={empty && emptyReplyLabel}>
              <Label>{yourReplyLabel}</Label>
              <Textarea
                ref={box}
                rows={2}
                value={text}
                onChange={(event) => {
                  setText(event.target.value)
                  setEmpty(false)
                }}
              />
            </Field>
          </form>
        )}
      </Card>
    </div>
  )
}
