import {
  createRouter,
  RouterProvider,
  type RouterHistory,
} from '@tanstack/react-router'
import { createContext, use, type ReactElement } from 'react'
import type { Plugin, PluginHost } from './host.js'

const HostContext = createContext<PluginHost<unknown> | undefined>(undefined)

/** The host a plugin was mounted by, for a component that is not a route. */
export function usePluginHost<C>(): PluginHost<C> {
  const host = use(HostContext)
  if (!host)
    throw new Error('usePluginHost needs a plugin mounted by mountPlugin')
  return host as PluginHost<C>
}

export interface MountOptions<C> {
  host: PluginHost<C>
  /** Where the host mounts the plugin, such as `/reports`: the plugin's `/` is this path. */
  path: string
  /** The host's own history, so the plugin's links move the host's address bar. */
  history: RouterHistory
}

/** The host side: the element that renders `plugin`'s routes under `path`, on the host's history. The host renders it inside its `QueryClientProvider`, which the plugin's queries share, and keeps one element for as long as the plugin stays mounted. */
export function mountPlugin<C>(
  plugin: Plugin,
  { host, path, history }: MountOptions<C>,
): ReactElement {
  const router = createRouter({
    routeTree: plugin.routes,
    history,
    basepath: path,
    context: { host },
  })
  return (
    <HostContext value={host as PluginHost<unknown>}>
      <RouterProvider router={router} />
    </HostContext>
  )
}
