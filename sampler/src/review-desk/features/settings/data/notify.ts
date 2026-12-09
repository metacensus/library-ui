import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'

export const notifyQuery = queryOptions({
  queryKey: key('notify'),
  queryFn: () => read((db) => db.notify),
})
