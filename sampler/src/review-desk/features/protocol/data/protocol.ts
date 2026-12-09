import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import type { ProtocolVersion, Topic } from '../../../server/model'
import { closed } from '../../../server/rules'

/** A version of a protocol, with the name of who made it. */
export type Edition = ProtocolVersion & { who: string }

/** A topic's protocol versions, oldest first, and whether it takes no more. */
export const protocolQuery = (topic: Topic['id']) =>
  queryOptions({
    queryKey: key('protocol', topic),
    queryFn: () =>
      read((db) => {
        return {
          closed: closed(db.topics.find((t) => t.id === topic)!),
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
