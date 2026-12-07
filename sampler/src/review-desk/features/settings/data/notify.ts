import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'

/** What the person using the app is told about. */
export const notifyQuery = queryOptions({
  queryKey: key('notify'),
  queryFn: () => read((db) => db.notify),
})
