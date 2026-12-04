import { CommentThread, type PersonActor } from '@metacensus/library-ui'
import { useThread, type Thread } from '../records/CommentThreads'
import { threadsOf, type Person, type Survey } from './sample'

/** A survey's threads, as `me` replies to and resolves them. */
export function History({ survey, me }: { survey: Survey; me: Person }) {
  const actor: PersonActor = { kind: 'person', name: me.name }
  return (
    <section
      aria-labelledby="survey-history"
      style={{ display: 'grid', gap: '0.75rem' }}
    >
      <h2 id="survey-history">Discussion</h2>
      {threadsOf(survey).map((thread) => (
        <Discussed key={thread.id} thread={thread} me={actor} />
      ))}
    </section>
  )
}

function Discussed({ thread, me }: { thread: Thread; me: PersonActor }) {
  return <CommentThread {...useThread(thread, me)} level={3} />
}
