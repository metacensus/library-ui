import type { QueryClient } from '@tanstack/react-query'
import type { Db } from './model'

// How the desk's queries are keyed and refreshed. It imports nothing that
// reaches storage, so a node test can hold it to its word.

/** Every query's key starts with 'review-desk', so a write refreshes every
 *  query. */
export const key = (...parts: (string | number)[]) =>
  ['review-desk', ...parts] as const

/** The mutation `useWrite` makes: it writes what `change` makes of the records
 *  with its argument, then marks every desk query stale. */
export const writeOptions = <A>(
  queryClient: QueryClient,
  write: (change: (db: Db) => Db) => Promise<Db>,
  change: (db: Db, argument: A) => Db,
) => ({
  mutationFn: (argument: A) => write((db) => change(db, argument)),
  onSuccess: () => queryClient.invalidateQueries({ queryKey: key() }),
})
