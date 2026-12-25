import {
  createRootRouteWithContext,
  type AnyContext,
  type AnyRoute,
  type Register,
  type RootRoute,
} from '@tanstack/react-router'

/** What a host hands a plugin: its clients, `C`, and who is using it. The plugin
 *  calls the host's API through `clients`, so it carries no client of its own. */
export interface PluginHost<C> {
  clients: C
  identity: {
    login: string
    /** Whether the person may change what the plugin shows. */
    canWrite: boolean
  }
}

/** The router context every plugin route reads. */
export interface PluginContext<C> {
  host: PluginHost<C>
}

/** What a plugin's package exports: the route tree built on `createPluginRoot`. */
export interface Plugin {
  routes: AnyRoute
}

/** The root route a plugin builds its TanStack Router tree on. Its context
 *  holds the `host` that `mountPlugin` was given. */
export const createPluginRoot = <C>(): PluginRoot<C> =>
  createRootRouteWithContext<PluginContext<C>>()()

/** The root route `createPluginRoot` returns: what `createRootRouteWithContext`
 *  infers when called with no options, named through `@tanstack/react-router`
 *  so the package's declarations need no other TanStack package. */
type PluginRoot<C> = RootRoute<
  Register,
  undefined,
  PluginContext<C>,
  AnyContext,
  AnyContext,
  // TanStack's own default for loader deps, kept so the type is the inferred one.
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  {},
  undefined,
  unknown,
  unknown,
  unknown,
  unknown,
  undefined
>
