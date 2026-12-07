import type { QueryClient } from '@tanstack/react-query'
import type { RouteComponent } from '@tanstack/react-router'
import { z } from 'zod'

/** What every route's loader is handed. */
export type Context = { queryClient: QueryClient }

/** What a feature's `route.ts` gives its route, which the router wires as it
 *  is: a feature changes its route's behaviour without editing the router. */
export type Feature<S extends z.ZodType> = {
  component: RouteComponent
  /** Parses the address's search; `noSearch` where it takes none. */
  search: S
  /** Runs before the route renders: `context.queryClient.ensureQueryData`. */
  loader?: (args: {
    context: Context
    params: Record<string, string>
  }) => unknown
}

export const feature = <S extends z.ZodType>(options: Feature<S>) => options

/** A route's search where it takes none: it adds nothing to its children's. */
export const noSearch = z.object({}).transform((): Record<never, never> => ({}))
