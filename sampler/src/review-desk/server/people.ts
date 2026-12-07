import { queryOptions } from '@tanstack/react-query'
import { key } from './cache'
import { read } from './index'

// The reads every feature shares: who uses the app, and everyone.

/** The person using the app. */
export const meQuery = queryOptions({
  queryKey: key('me'),
  queryFn: () => read((db) => db.people.find((p) => p.id === db.me)!),
})

/** Everyone, in the records' order; find one by id in its data. */
export const peopleQuery = queryOptions({
  queryKey: key('people'),
  queryFn: () => read((db) => db.people),
})
