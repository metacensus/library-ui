import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
} from '@tanstack/react-router'
import Audit from './features/audit/components/Audit'
import History from './features/history/components/History'
import { historySearch } from './features/history/model/search'
import Paper from './features/paper/components/Paper'
import People from './features/people/components/People'
import Protocol from './features/protocol/components/Protocol'
import Report from './features/report/components/Report'
import Settings from './features/settings/components/Settings'
import Evidence from './features/topic/components/Evidence'
import Summary from './features/topic/components/Summary'
import TopicPage from './features/topic/components/TopicPage'
import Votes from './features/topic/components/Votes'
import Topics from './features/topics/components/Topics'
import { topicsSearch } from './features/topics/model/search'
import Missing from './Missing'
import Shell from './Shell'

// Every route, on hash history: the sampler serves /app/ as one static page.

const root = createRootRoute({ component: Shell })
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
  validateSearch: (search) => topicsSearch.parse(search),
  component: Topics,
})
const topic = createRoute({
  ...parent,
  path: '/topics/$topic',
  component: TopicPage,
})
const tab = { getParentRoute: () => topic }
const summary = createRoute({ ...tab, path: '/', component: Summary })
const evidence = createRoute({ ...tab, path: 'evidence', component: Evidence })
const votes = createRoute({ ...tab, path: 'votes', component: Votes })
const protocol = createRoute({ ...tab, path: 'protocol', component: Protocol })
const history = createRoute({
  ...tab,
  path: 'history',
  validateSearch: (search) => historySearch.parse(search),
  component: History,
})
const paper = createRoute({
  ...parent,
  path: '/topics/$topic/papers/$paper',
  component: Paper,
})
const report = createRoute({
  ...parent,
  path: '/topics/$topic/report',
  component: Report,
})
const audit = createRoute({
  ...parent,
  path: '/topics/$topic/audit',
  component: Audit,
})
const people = createRoute({ ...parent, path: '/people', component: People })
const settings = createRoute({
  ...parent,
  path: '/settings',
  component: Settings,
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
  defaultNotFoundComponent: Missing,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
