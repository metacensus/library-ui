import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import { known } from '../../../server/model'

export const notifyQuery = queryOptions({
  queryKey: key('notify'),
  queryFn: () => read((db) => known(db.notify)),
})
