import { notFound } from '@tanstack/react-router'
import { feature, noSearch } from '../../feature'
import { meQuery, peopleQuery } from '../../server/people'
import Paper from './components/Paper'
import PaperFailed from './components/PaperFailed'
import { paperQuery } from './data/paper'

export const paperRoute = feature({
  component: Paper,
  search: noSearch,
  errorComponent: PaperFailed,
  // Holds the address until the paper, its PDF and the people are there; a
  // paper with no PDF fails here, so its screen is the error with its retry.
  loader: async ({ context: { queryClient }, params }) => {
    const [data] = await Promise.all([
      queryClient.ensureQueryData(paperQuery(params.paper!)),
      queryClient.ensureQueryData(meQuery),
      queryClient.ensureQueryData(peopleQuery),
    ])
    if (data?.paper.topic !== params.topic) throw notFound()
  },
})
