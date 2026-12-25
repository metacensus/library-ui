import { notFound } from '@tanstack/react-router'
import { feature, noSearch } from '../../feature'
import { meQuery, peopleQuery } from '../../server/people'
import Paper from './components/Paper'
import PaperFailed from './components/PaperFailed'
import PaperPending from './components/PaperPending'
import { paperQuery } from './data/paper'

export const paperRoute = feature({
  component: Paper,
  search: noSearch,
  pendingComponent: PaperPending,
  errorComponent: PaperFailed,
  loader: async ({ context: { queryClient }, params }) => {
    const [data] = await Promise.all([
      queryClient.ensureQueryData(paperQuery(params.topic!, params.paper!)),
      queryClient.ensureQueryData(meQuery),
      queryClient.ensureQueryData(peopleQuery),
    ])
    if (!data) throw notFound()
  },
})
