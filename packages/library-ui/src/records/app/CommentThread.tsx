import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { Button } from '../../controls/Button.js'
import { Field, Label, Textarea } from '../../controls/form.js'
import { StatusChip } from '../../feedback/StatusChip.js'
import { StatusLine } from '../../feedback/StatusLine.js'
import { Card } from '../../surfaces/Card.js'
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
  /** Absent while the thread is open. */
  resolved?: { by: PersonActor; at: Instant }
  onResolve?: () => void | Promise<void>
  onReopen?: () => void | Promise<void>
  id?: string
  openLabel?: string
  resolvedLabel?: string
  sendingLabel?: string
  sentLabel?: string
  notSentLabel?: string
} & (
    | { onReply?: undefined; me?: undefined }
    | { onReply: (text: string) => void | Promise<void>; me: PersonActor }
  )

export function CommentThread({
  about,
  level,
  comments,
  resolved,
  onResolve,
  onReopen,
  onReply,
  me,
  id,
  now,
  timeZone,
  openLabel = 'Open',
  resolvedLabel = 'Resolved',
  sendingLabel = 'Sending your reply',
  sentLabel = 'Reply sent',
  notSentLabel = 'Not sent. Your reply is still here.',
}: CommentThreadProps) {
  const [text, setText] = useState('')
  const [empty, setEmpty] = useState(false)
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>(
    'idle',
  )
  const sending = useRef(false)
  const resolveAfter = useRef(false)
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

  const resolve = () => {
    focusNext.current = 'summary'
    return onResolve?.()
  }

  /** Sends the box's text, then resolves if Resolve sent it; a second send
   *  while one is pending does nothing. */
  const send = async (andResolve: boolean) => {
    if (!onReply || sending.current) return
    if (!text.trim()) {
      setEmpty(true)
      box.current?.focus()
      return
    }
    sending.current = true
    resolveAfter.current = andResolve
    setState('busy')
    try {
      await onReply(text)
    } catch {
      setState('failed')
      return
    } finally {
      sending.current = false
    }
    setText((current) => (current === text ? '' : current))
    setState('done')
    if (andResolve) await resolve()
  }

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
          title={about}
          level={level}
          status={<StatusChip tone="positive">{resolvedLabel}</StatusChip>}
          meta={
            <>
              Resolved by <ActorName actor={resolved.by} />,{' '}
              <When at={resolved.at} now={now} timeZone={timeZone} />
            </>
          }
          actions={
            onReopen && (
              <Button
                variant="secondary"
                onClick={() => {
                  focusNext.current = 'reply'
                  return onReopen()
                }}
              >
                Reopen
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
          actions={
            onResolve && (
              <Button
                variant="secondary"
                onClick={() => (text.trim() ? send(true) : resolve())}
              >
                {text.trim() ? 'Reply and resolve' : 'Resolve'}
              </Button>
            )
          }
        >
          {list}
          {onReply && (
            <form
              noValidate
              className="mc-comment-thread-reply"
              aria-busy={state === 'busy'}
              onSubmit={(event: FormEvent) => {
                event.preventDefault()
                void send(false)
              }}
            >
              <Field error={empty && 'Write a reply first.'}>
                <Label>Your reply</Label>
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
                <Button type="submit">Reply</Button>
                <StatusLine
                  state={state}
                  fix={
                    <Button
                      variant="secondary"
                      onClick={() => send(resolveAfter.current)}
                    >
                      Try again
                    </Button>
                  }
                >
                  {
                    {
                      idle: `You reply as ${me.name}`,
                      busy: sendingLabel,
                      done: sentLabel,
                      failed: notSentLabel,
                    }[state]
                  }
                </StatusLine>
              </div>
            </form>
          )}
        </Card>
      )}
    </div>
  )
}
