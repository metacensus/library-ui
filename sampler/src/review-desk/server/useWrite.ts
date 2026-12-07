import { useMutation, useQueryClient } from '@tanstack/react-query'
import { writeOptions } from './cache'
import { write } from './index'
import type { Db } from './model'

/** A mutation that writes what `change`, usually a rule, makes of the records
 *  with its argument, then refreshes every query. Its error is the rule's.
 *  `change` takes one argument: a rule taking more is wrapped, as in
 *  `useWrite((db, { thread, ...said }: Said) => comment(db, thread, said))`. */
export function useWrite<A>(change: (db: Db, argument: A) => Db) {
  return useMutation(writeOptions(useQueryClient(), write, change))
}
