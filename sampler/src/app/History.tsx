import { useEffect, useState } from 'react'
import {
  Attribution,
  Button,
  CommentThread,
  StatusChip,
  Timeline,
  type PersonActor,
} from '@metacensus/library-ui'
import { useThread, type Thread } from '../records/CommentThreads'
import { historyOf, threadsOf, type Person, type Survey } from './sample'

/** A survey's history: where each answer came from, what happened to it, and
 *  what people said, which they reply to and resolve as `me`. The survey is
 *  signed off only once no thread is open. */
export function History({ survey, me }: { survey: Survey; me: Person }) {
  const actor: PersonActor = { kind: 'person', name: me.name }
  const threads = threadsOf(survey)
  const { answers, events } = historyOf(survey)
  const [open, setOpen] = useState(
    () => new Set(threads.filter((t) => !t.resolved).map((t) => t.id)),
  )
  const [signedOff, setSignedOff] = useState(false)
  const holding = threads.filter((t) => open.has(t.id))
  const about = (id: string) => threads.find((t) => t.id === id)!.about

  return (
    <section aria-labelledby="survey-history" className="app-history">
      <h2 id="survey-history">History</h2>
      <h3>Answers</h3>
      <ul role="list" className="app-answers">
        {answers.map(({ id, label, steps }) => (
          <li key={id}>
            <span className="app-answer-label">{label}</span>
            <span className="app-answer-value">{steps.at(-1)!.value}</span>
            <Attribution
              steps={steps}
              label={`Where ${label} came from`}
              timeZone="UTC"
            />
          </li>
        ))}
      </ul>
      <h3>Timeline</h3>
      <Timeline
        label={`What happened to ${survey.name}`}
        timeZone="UTC"
        events={events.map(({ thread, ...event }) => ({
          ...event,
          detail: thread ? (
            <a href={`#${thread}`}>
              Read the thread on {about(thread).toLowerCase()}
            </a>
          ) : (
            event.detail
          ),
        }))}
      />
      <h3>Discussion</h3>
      {threads.map((thread) => (
        <Discussed
          key={thread.id}
          thread={thread}
          me={actor}
          onOpen={(isOpen) =>
            setOpen((now) => {
              const next = new Set(now)
              if (isOpen) next.add(thread.id)
              else next.delete(thread.id)
              return next
            })
          }
        />
      ))}
      <div className="app-signoff">
        {signedOff ? (
          <StatusChip tone="positive">{`Signed off by ${me.name}`}</StatusChip>
        ) : (
          <>
            <Button
              disabled={holding.length > 0}
              aria-describedby="survey-signoff-why"
              onClick={() => setSignedOff(true)}
            >
              Sign off this survey
            </Button>
            <p id="survey-signoff-why" className="app-signoff-why">
              {holding.length > 0
                ? `Held: ${holding.length === 1 ? 'the thread' : 'the threads'} on ${holding.map((t) => t.about.toLowerCase()).join(' and ')} ${holding.length === 1 ? 'is' : 'are'} still open. Resolve ${holding.length === 1 ? 'it' : 'them'} to sign off.`
                : 'Every thread is resolved, so the survey can be signed off.'}
            </p>
          </>
        )}
      </div>
    </section>
  )
}

function Discussed({
  thread,
  me,
  onOpen,
}: {
  thread: Thread
  me: PersonActor
  onOpen: (open: boolean) => void
}) {
  const props = useThread(thread, me)
  const open = !props.resolved
  useEffect(() => onOpen(open), [open])
  return <CommentThread {...props} level={4} />
}
