import {
  CommentThread,
  Notice,
  Timeline,
  type TimelineEvent,
} from '@metacensus/library-ui'
import { useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { useHref } from '../../../href'
import Screen from '../../../Screen'
import { meQuery } from '../../../server/people'
import { comment, resolveThread } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'
import { historyQuery } from '../data/history'
import './History.css'
import OpenThread from './OpenThread'

const route = getRouteApi('/topics/$topic/history')

export default function History() {
  const { topic } = route.useParams()
  const { thread } = route.useSearch()
  const href = useHref()
  const { data: me } = useSuspenseQuery(meQuery)
  const { data } = useSuspenseQuery(historyQuery(topic))
  const reply = useWrite(
    (db, { thread, body }: { thread: string; body: string }) =>
      comment(db, thread, { by: me.id, at: new Date().toISOString(), body }),
  )
  const resolve = useWrite((db, thread: string) =>
    resolveThread(db, thread, { by: me.id, at: new Date().toISOString() }),
  )

  // A thread the address names is shown open, where it is.
  const linked = useRef<HTMLLIElement>(null)
  useEffect(() => {
    linked.current?.querySelector('details')?.setAttribute('open', '')
    linked.current?.scrollIntoView({ block: 'center' })
  }, [thread])

  const asMe = { kind: 'person', name: me.name } as const
  const open = data.threads.filter((t) => !t.resolved)
  const events = data.happened.map(
    ({ id, at, who, act, thread: about, detail }): TimelineEvent => ({
      id,
      at,
      actor: { kind: 'person', name: who },
      act: about ? (
        <>
          {act}{' '}
          <a
            href={href({
              to: '/topics/$topic/history',
              params: { topic },
              search: { thread: about.id },
            })}
          >
            {about.about}
          </a>
        </>
      ) : (
        act
      ),
      detail,
    }),
  )

  return (
    <Screen id="history">
      <h2>History</h2>
      <section>
        <h3>What happened</h3>
        <Timeline label="Topic events" events={events} order="newest" />
      </section>
      <section>
        <h3>Discussion</h3>
        {data.stage !== 'signed-off' && data.stage !== 'published' && (
          <Notice tone={open.length ? 'info' : 'success'}>
            {open.length
              ? `${open.length} open ${open.length === 1 ? 'thread holds' : 'threads hold'} the topic’s sign-off.`
              : 'No open thread holds the topic’s sign-off.'}
          </Notice>
        )}
        <ul role="list" className="review-desk-threads">
          {[...open, ...data.threads.filter((t) => t.resolved)].map((t) => (
            <li
              key={t.id}
              ref={t.id === thread ? linked : undefined}
              data-thread={t.id}
              aria-current={t.id === thread ? 'location' : undefined}
            >
              <CommentThread
                about={t.about}
                level={4}
                comments={t.comments.map((c) => ({
                  id: c.id,
                  author: { kind: 'person', name: c.who },
                  at: c.at,
                  body: c.body,
                }))}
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
                }}
              />
            </li>
          ))}
        </ul>
      </section>
      <OpenThread topic={topic} />
    </Screen>
  )
}
