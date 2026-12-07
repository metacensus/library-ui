import {
  createHashHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
} from '@tanstack/react-router'
import type { z } from 'zod'
import type { Context, Feature } from './feature'
import { auditRoute } from './features/audit/route'
import { historyRoute } from './features/history/route'
import { paperRoute } from './features/paper/route'
import { peopleRoute } from './features/people/route'
import { protocolRoute } from './features/protocol/route'
import { reportRoute } from './features/report/route'
import { settingsRoute } from './features/settings/route'
import {
  evidenceRoute,
  summaryRoute,
  topicRoute,
  votesRoute,
} from './features/topic/route'
import { topicsRoute } from './features/topics/route'
import Failed from './Failed'
import Missing from './Missing'
import Pending from './Pending'
import { queryClient } from './queries'
import Shell from './Shell'

// Every route, on hash history: the sampler serves /app/ as one static page.
// Each takes its component, search and loader from its feature's route.ts.

const wired = <S extends z.ZodType, D>({
  search,
  beforeLoad,
  loader,
  ...rest
}: Feature<S, D>) => ({
  ...rest,
  validateSearch: (raw: Record<string, unknown>): z.output<S> =>
    search.parse(raw),
  // Typed by their context alone, so their loose params never widen the
  // path's.
  beforeLoad: beforeLoad as ((args: { context: Context }) => void) | undefined,
  loader: loader as
    ((args: { context: Context; deps: D }) => unknown) | undefined,
})

const root = createRootRouteWithContext<Context>()({ component: Shell })
const parent = { getParentRoute: () => root }

// Each route is a const of its own: built inside addChildren's array, a path
// would widen to string and the route's types with it.
const home = createRoute({
  ...parent,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/topics' })
  },
})
const topics = createRoute({
  ...parent,
  path: '/topics',
  ...wired(topicsRoute),
})
const topic = createRoute({
  ...parent,
  path: '/topics/$topic',
  ...wired(topicRoute),
})
const tab = { getParentRoute: () => topic }
const summary = createRoute({ ...tab, path: '/', ...wired(summaryRoute) })
const evidence = createRoute({
  ...tab,
  path: 'evidence',
  ...wired(evidenceRoute),
})
const votes = createRoute({ ...tab, path: 'votes', ...wired(votesRoute) })
const protocol = createRoute({
  ...tab,
  path: 'protocol',
  ...wired(protocolRoute),
})
const history = createRoute({ ...tab, path: 'history', ...wired(historyRoute) })
const paper = createRoute({
  ...parent,
  path: '/topics/$topic/papers/$paper',
  ...wired(paperRoute),
})
const report = createRoute({
  ...parent,
  path: '/topics/$topic/report',
  ...wired(reportRoute),
})
const audit = createRoute({
  ...parent,
  path: '/topics/$topic/audit',
  ...wired(auditRoute),
})
const people = createRoute({
  ...parent,
  path: '/people',
  ...wired(peopleRoute),
})
const settings = createRoute({
  ...parent,
  path: '/settings',
  ...wired(settingsRoute),
})

const routeTree = root.addChildren([
  home,
  topics,
  topic.addChildren([summary, evidence, votes, protocol, history]),
  paper,
  report,
  audit,
  people,
  settings,
])

export const router = createRouter({
  routeTree,
  history: createHashHistory(),
  context: { queryClient },
  defaultNotFoundComponent: Missing,
  defaultErrorComponent: Failed,
  defaultPendingComponent: Pending,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
