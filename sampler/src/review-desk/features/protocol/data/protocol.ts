import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import type { ProtocolVersion, Topic } from '../../../server/model'
import { stageOf } from '../../../server/rules'

/** A version of a protocol, with the name of who made it. */
export type Edition = ProtocolVersion & { who: string }

/** A topic's protocol versions, oldest first, and whether its protocol is
 *  closed: once the topic is signed off it takes no new version. */
export const protocolQuery = (topic: Topic['id']) =>
  queryOptions({
    queryKey: key('protocol', topic),
    queryFn: () =>
      read((db) => {
        const stage = stageOf(db.topics.find((t) => t.id === topic)!)
        return {
          closed: stage === 'signed-off' || stage === 'published',
          versions: db.protocols
            .filter((p) => p.topic === topic)
            .sort((a, b) => a.version - b.version)
            .map((p): Edition => ({
              ...p,
              who: db.people.find((person) => person.id === p.by)!.name,
            })),
        }
      }),
  })
