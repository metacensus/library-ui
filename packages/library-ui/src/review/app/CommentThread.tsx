import {
  useEffect,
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
import {
  ActorMark,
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
  /** Ignored while the thread is open. */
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
}: CommentThreadProps) {
  const [text, setText] = useState('')
  const [empty, setEmpty] = useState(false)
  const [state, setState] = useState<{
    act: Act
    is: 'idle' | 'busy' | 'done' | 'failed'
  }>({ act: 'reply', is: 'idle' })
  const pending = useRef(false)
  const retry = useRef<'reply' | 'replyAndResolve' | 'resolve'>('reply')
  const focusNext = useRef<'summary' | 'reply'>(undefined)
  const root = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const isResolved = resolved !== undefined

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
    call: () => void | Promise<void>,
    focus?: 'summary' | 'reply',
  ) => {
    pending.current = true
    focusNext.current = focus
    setState({ act, is: 'busy' })
    try {
      await call()
      // eslint-disable-next-line no-restricted-syntax -- the failure shows as the thread's failed state
    } catch {
      focusNext.current = undefined
      setState({ act, is: 'failed' })
      return false
    } finally {
      pending.current = false
    }
    setState({ act, is: 'done' })
    return true
  }

  const resolve = async () => {
    if (!onResolve || pending.current) return
    retry.current = 'resolve'
    await run('resolve', onResolve, 'summary')
  }

  const reply = async (andResolve: boolean) => {
    if (!onReply || pending.current) return
    if (!text.trim()) {
      setEmpty(true)
      box.current?.focus()
      return
    }
    const sent = text
    retry.current = andResolve ? 'replyAndResolve' : 'reply'
    if (!(await run('reply', () => onReply(sent)))) return
    setText((current) => (current === sent ? '' : current))
    if (andResolve) await resolve()
  }

  const reopen = () =>
    onReopen && !pending.current && run('reopen', onReopen, 'reply')

  const line =
    state.act === 'reopen' || (state.act === 'resolve' && state.is === 'done')
      ? 'idle'
      : state.is
  const words = {
    reply: { busy: sendingLabel, done: sentLabel, failed: notSentLabel },
    resolve: { busy: resolvingLabel, done: '', failed: notResolvedLabel },
    reopen: { busy: '', done: '', failed: '' },
  }[state.act]

  const comment = (c: ThreadComment) => (
    <li key={c.id}>
      <ActorMark actor={c.author} />
      <div>
        <ActorName actor={c.author} />{' '}
        <When at={c.at} now={now} timeZone={timeZone} />
        <div className="mc-comment-thread-body">{c.body}</div>
      </div>
    </li>
  )
  const list = (
    <ol role="list" className="mc-comment-thread-comments">
      {[...comments].sort(byTime).map(comment)}
    </ol>
  )

  return (
    <div id={id} ref={root} className="mc-comment-thread">
      {resolved ? (
        <Card
          collapsible
          defaultOpen={defaultOpen}
          title={about}
          level={level}
          status={<StatusChip tone="positive">{resolvedLabel}</StatusChip>}
          meta={
            <>
              Resolved by <ActorName actor={resolved.by} />,{' '}
              <When at={resolved.at} now={now} timeZone={timeZone} />
            </>
          }
          secondaryActions={
            onReopen && (
              <Button variant="secondary" onClick={reopen}>
                {reopenLabel}
              </Button>
            )
          }
        >
          {list}
        </Card>
      ) : (
        <Card
          title={about}
          level={level}
          status={<StatusChip tone="progress">{openLabel}</StatusChip>}
          secondaryActions={
            onResolve && (
              <Button
                variant="secondary"
                onClick={() => (text.trim() ? reply(true) : resolve())}
              >
                {text.trim() ? replyAndResolveLabel : resolveLabel}
              </Button>
            )
          }
        >
          {list}
          {onReply && (
            <form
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
                  rows={3}
                  value={text}
                  onChange={(event) => {
                    setText(event.target.value)
                    setEmpty(false)
                  }}
                />
              </Field>
              <div className="mc-comment-thread-send">
                <Button type="submit">{replyLabel}</Button>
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
              </div>
            </form>
          )}
        </Card>
      )}
    </div>
  )
}
