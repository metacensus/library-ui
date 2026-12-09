import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import { NOTIFY } from '../../../server/model'

export const notifyQuery = queryOptions({
  queryKey: key('notify'),
  queryFn: () => read((db) => db.notify.filter((k) => NOTIFY.includes(k))),
})
