import { useMutation, useQueryClient } from '@tanstack/react-query'
import { key, write } from './index'
import type { Db } from './model'

/** A mutation that writes what `change`, usually a rule, makes of the records
 *  with its argument, then refreshes every query. Its error is the rule's. */
export function useWrite<A>(change: (db: Db, argument: A) => Db) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (argument: A) => write((db) => change(db, argument)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key() }),
  })
}
