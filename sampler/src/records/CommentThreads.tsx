import { useRef, useState } from 'react'
import {
  CommentThread,
  type PersonActor,
  type ThreadComment,
} from '@metacensus/library-ui'

export type Thread = {
  id: string
  about: string
  comments: ThreadComment[]
  resolved?: { by: PersonActor; at: Date | string }
}

/** A thread's state and callbacks, as `me` replies to, resolves and reopens
 *  it. The first reply sent fails, as a dropped connection would, or every
 *  one, `offline`. */
export function useThread(initial: Thread, me: PersonActor, offline = false) {
  const [thread, setThread] = useState(initial)
  const dropped = useRef(false)
  return {
    ...thread,
    me,
    onReply: (body: string) =>
      new Promise<void>((resolve, reject) =>
        setTimeout(() => {
          if (offline || !dropped.current) {
            dropped.current = true
            return reject(new Error('The connection dropped.'))
          }
          setThread((t) => ({
            ...t,
            comments: [
              ...t.comments,
              {
                id: `${t.comments.length + 1}`,
                author: me,
                at: new Date(),
                body,
              },
            ],
          }))
          resolve()
        }, 900),
      ),
    onResolve: () =>
      setThread((t) => ({ ...t, resolved: { by: me, at: new Date() } })),
    onReopen: () => setThread((t) => ({ ...t, resolved: undefined })),
  }
}

export const EXAMPLE: PersonActor = { kind: 'person', name: 'A. Example' }
export const SAMPLE: PersonActor = { kind: 'person', name: 'B. Sample' }

export const DOSE: Thread = {
  id: 'dose',
  about: 'The dose, 46%',
  comments: [
    {
      id: '1',
      author: EXAMPLE,
      at: '2026-12-01T10:40:00Z',
      body: 'The extractor read 42%. Is 46% right?',
    },
    {
      id: '2',
      author: SAMPLE,
      at: '2026-12-02T09:05:00Z',
      body: 'Table 2 on page 4 gives 46% for carriers.',
    },
  ],
}

/** A thread hydrated, as `EXAMPLE` would use it. */
export function Replying({
  thread = DOSE,
  offline,
}: {
  thread?: Thread
  offline?: boolean
}) {
  return <CommentThread {...useThread(thread, EXAMPLE, offline)} level={3} />
}
