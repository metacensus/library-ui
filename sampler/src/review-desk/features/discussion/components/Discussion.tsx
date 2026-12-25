import {
  Button,
  CommentThread,
  Disclosure,
  EmptyState,
  Notice,
  Timeline,
  type TimelineEvent,
} from '@metacensus/library-ui'
import { useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { useAnnounce } from '../../../announce'
import Screen from '../../../Screen'
import { meQuery } from '../../../server/people'
import { comment, resolveThread } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'
import { discussionQuery, type Discussion as Thread } from '../data/discussion'
import './Discussion.css'
import OpenThread from './OpenThread'

const route = getRouteApi('/topics/$topic/discussion')

/** A topic's discussion: a thread opened at its head, the open threads,
 *  newest first, then the resolved ones folded, and what happened on it. */
export default function Discussion() {
  const { topic } = route.useParams()
  const { thread } = route.useSearch()
  const { data: me } = useSuspenseQuery(meQuery)
  const { data } = useSuspenseQuery(discussionQuery(topic))
  const reply = useWrite(
    (db, { thread, body }: { thread: string; body: string }) =>
      comment(db, thread, { by: me.id, at: new Date().toISOString(), body }),
  )
  const resolve = useWrite((db, thread: string) =>
    resolveThread(db, thread, { by: me.id, at: new Date().toISOString() }),
  )
  const announce = useAnnounce()
  // The thread just opened, which grows in at the top and takes focus.
  const [opened, setOpened] = useState<string>()
  const composer = useRef<HTMLDivElement>(null)

  const linked = useRef<HTMLLIElement>(null)
  useEffect(() => {
    linked.current?.scrollIntoView({ block: 'center' })
  }, [thread])
  const self = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (opened)
      self.current
        ?.querySelector<HTMLElement>(`[data-thread="${opened}"]`)
        ?.focus()
  }, [opened])

  const asMe = { kind: 'person', name: me.name } as const
  const events = data.happened.map(
    ({ id, at, who, act, thread: about, detail }): TimelineEvent => ({
      id,
      at,
      actor: { kind: 'person', name: who },
      act: about ? (
        <>
          {act}{' '}
          <Link
            to="/topics/$topic/discussion"
            params={{ topic }}
            search={{ thread: about.id }}
          >
            {about.about}
          </Link>
        </>
      ) : (
        act
      ),
      detail,
    }),
  )
  const open = data.threads.filter((t) => !t.resolved)
  const resolved = data.threads.filter((t) => t.resolved)

  /** Opens the composer and puts the caret in its first field. */
  const compose = () => {
    const fold = composer.current?.querySelector('details')
    if (fold) fold.open = true
    composer.current?.querySelector<HTMLInputElement>('input')?.focus()
  }

  const item = (t: Thread) => (
    <li
      key={t.id}
      ref={t.id === thread ? linked : undefined}
      data-thread={t.id}
      aria-current={t.id === thread ? 'location' : undefined}
      className={t.id === opened ? 'mc-grow' : undefined}
      data-entering={t.id === opened ? '' : undefined}
      tabIndex={t.id === opened ? -1 : undefined}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget)
          event.currentTarget.removeAttribute('data-entering')
      }}
    >
      <CommentThread
        about={t.about}
        level={3}
        comments={t.comments.map((c) => ({
          id: c.id,
          author: { kind: 'person', name: c.who },
          at: c.at,
          body: c.body,
        }))}
        defaultOpen={t.id === thread}
        resolved={
          t.resolved && {
            by: { kind: 'person', name: t.resolved.who },
            at: t.resolved.at,
          }
        }
        me={asMe}
        onReply={async (body) => {
          await reply.mutateAsync({ thread: t.id, body })
        }}
        onResolve={async () => {
          await resolve.mutateAsync(t.id)
          void announce('threads', {
            title: 'Thread resolved',
            body: t.about,
            tone: 'positive',
          })
        }}
      />
    </li>
  )

  return (
    <Screen id="discussion">
      <div ref={self} className="review-desk-discussion">
        <div ref={composer}>
          <OpenThread
            topic={topic}
            subjects={data.subjects}
            open={data.threads.length === 0}
            onOpened={setOpened}
          />
        </div>
        {!data.closed && (
          <Notice tone={data.openCount ? 'info' : 'positive'}>
            {data.openCount
              ? `${data.openCount} open ${data.openCount === 1 ? 'thread holds' : 'threads hold'} the topic’s sign-off.`
              : 'No open thread holds the topic’s sign-off.'}
          </Notice>
        )}
        {data.threads.length === 0 ? (
          <EmptyState
            title="No one has opened a thread"
            action={
              <Button variant="secondary" onClick={compose}>
                Open a thread
              </Button>
            }
          >
            A thread asks the topic’s reviewers a question, about a paper or the
            protocol; an open one holds sign-off.
          </EmptyState>
        ) : (
          <>
            {open.length > 0 && (
              <ul role="list" className="review-desk-threads">
                {open.map(item)}
              </ul>
            )}
            {resolved.length > 0 && (
              <Disclosure
                label={`${resolved.length} resolved ${resolved.length === 1 ? 'thread' : 'threads'}`}
                defaultOpen={resolved.some((t) => t.id === thread)}
                set={0}
              >
                <ul role="list" className="review-desk-threads">
                  {resolved.map(item)}
                </ul>
              </Disclosure>
            )}
          </>
        )}
        <section aria-labelledby="discussion-events">
          <h2 id="discussion-events">What happened</h2>
          <Timeline label="Topic events" events={events} order="newest" />
        </section>
      </div>
    </Screen>
  )
}
