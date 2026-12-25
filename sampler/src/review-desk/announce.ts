import { useToast } from '@metacensus/library-ui'
import { useQueryClient } from '@tanstack/react-query'
import { notifyQuery } from './features/settings/data/notify'
import { NOTIFY, type Notify } from './server/model'

/** Raises a toast for an outcome of `kind`, where Settings has the desk tell
 *  the person about that kind. It reads the setting as the outcome lands, so a
 *  change saved a moment ago governs it. Where the setting can't be read, it
 *  toasts every kind, as a new desk does: an outcome the person just caused
 *  isn't lost to a failed read. */
export function useAnnounce() {
  const toast = useToast()
  const queryClient = useQueryClient()
  return async (kind: Notify, said: Parameters<typeof toast.show>[0]) => {
    const wanted = await queryClient
      .fetchQuery(notifyQuery)
      // eslint-disable-next-line no-restricted-syntax -- an unreadable setting toasts every kind, as NOTIFY names
      .catch(() => NOTIFY)
    if (wanted.includes(kind)) toast.show(said)
  }
}
