import { useToast } from '@metacensus/library-ui'
import { useQueryClient } from '@tanstack/react-query'
import { notifyQuery } from './features/settings/data/notify'
import type { Notify } from './server/model'

/** Raises a toast for an outcome of `kind`, where Settings has the desk tell
 *  the person about that kind. It reads the setting as the outcome lands, so a
 *  change saved a moment ago governs it. */
export function useAnnounce() {
  const toast = useToast()
  const queryClient = useQueryClient()
  return async (kind: Notify, said: Parameters<typeof toast.show>[0]) => {
    if ((await queryClient.fetchQuery(notifyQuery)).includes(kind))
      toast.show(said)
  }
}
