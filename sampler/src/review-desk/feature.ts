import type { QueryClient } from '@tanstack/react-query'
import type {
  ErrorRouteComponent,
  RouteComponent,
} from '@tanstack/react-router'
import { z } from 'zod'

/** What every route's loader and beforeLoad are handed. */
export type Context = { queryClient: QueryClient }

/** What a feature's `route.ts` gives its route, which the router wires as it
 *  is: a feature changes its route's behaviour without editing the router.
 *  Each is optional but the component and its search. */
export type Feature<S extends z.ZodType, D = Record<never, never>> = {
  component: RouteComponent
  /** Parses the address's search; `noSearch` where it takes none. */
  search: S
  /** Shown while its loader runs past a second; else the router's
   *  LoadingState. */
  pendingComponent?: RouteComponent
  /** Shown when its loader or beforeLoad throws; else the router's
   *  ErrorState, whose retry runs the loaders again. */
  errorComponent?: ErrorRouteComponent
  /** Runs before the loader, as each address resolves: throw `redirect(...)`
   *  to send the address elsewhere. */
  beforeLoad?: (args: {
    context: Context
    params: Record<string, string>
    search: z.output<S>
  }) => void
  /** What of the search the loader reads, handed it as `deps`; the loader
   *  runs again when they change. */
  loaderDeps?: (args: { search: z.output<S> }) => D
  /** Runs before the route renders. Awaiting
   *  `context.queryClient.ensureQueryData(...)` holds the route until its data
   *  is there, and a failure shows the error component; `prefetchQuery`, not
   *  awaited, renders at once and leaves the states to the component. */
  loader?: (args: {
    context: Context
    params: Record<string, string>
    deps: D
  }) => unknown
}

export const feature = <S extends z.ZodType, D = Record<never, never>>(
  options: Feature<S, D>,
) => options

/** A route's search where it takes none: it adds nothing to its children's. */
export const noSearch = z.object({}).transform((): Record<never, never> => ({}))
