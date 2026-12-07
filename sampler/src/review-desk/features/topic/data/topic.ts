import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import type { Topic } from '../../../server/model'

/** A topic, or null when there is none by that id. */
export const topicQuery = (id: Topic['id']) =>
  queryOptions({
    queryKey: key('topics', id),
    queryFn: () => read((db) => db.topics.find((t) => t.id === id) ?? null),
  })
