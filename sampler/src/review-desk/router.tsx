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
import { discussionRoute } from './features/discussion/route'
import { paperRoute } from './features/paper/route'
import { peopleRoute } from './features/people/route'
import { protocolRoute } from './features/protocol/route'
import { reportRoute } from './features/report/route'
import { settingsRoute } from './features/settings/route'
import {
  evidenceRoute,
  overviewRoute,
  papersRoute,
  topicRoute,
  votesRoute,
} from './features/topic/route'
import { topicsRoute } from './features/topics/route'
import { workRoute } from './features/work/route'
import Failed from './Failed'
import Missing from './Missing'
import Pending from './Pending'
import { queryClient } from './queries'
import { markNavigated } from './Screen'
import Shell from './Shell'

// Every route, on hash history: the sampler serves /app/ as one static page.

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
    throw redirect({ to: '/work' })
  },
})
const work = createRoute({ ...parent, path: '/work', ...wired(workRoute) })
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
const overview = createRoute({ ...tab, path: '/', ...wired(overviewRoute) })
const papers = createRoute({ ...tab, path: 'papers', ...wired(papersRoute) })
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
const discussion = createRoute({
  ...tab,
  path: 'discussion',
  ...wired(discussionRoute),
})
// `history` sends to Discussion, its `?thread=` kept, so its links work.
const history = createRoute({
  ...tab,
  path: 'history',
  validateSearch: discussionRoute.search.parse,
  beforeLoad: ({ params, search }) => {
    throw redirect({ to: '/topics/$topic/discussion', params, search })
  },
})
const paper = createRoute({
  ...parent,
  path: '/topics/$topic/papers/$paper',
  ...wired(paperRoute),
  // Each paper starts its screen afresh: what was settled or selected on one
  // is not carried to the next.
  remountDeps: ({ params }) => params.paper,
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
  work,
  topics,
  topic.addChildren([
    overview,
    protocol,
    papers,
    evidence,
    votes,
    discussion,
    history,
  ]),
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
  defaultPendingMs: 500,
})

// A screen arriving after the first takes focus to its heading.
router.subscribe('onBeforeNavigate', ({ fromLocation }) => {
  if (fromLocation) markNavigated()
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
