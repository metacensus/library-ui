import type { LinkProps } from '@metacensus/library-ui'
import {
  useLinkProps,
  useRouter,
  type ValidateNavigateOptions,
} from '@tanstack/react-router'
import type { ComponentPropsWithRef, MouseEvent } from 'react'

const ACTIVE = new Set(['className', 'children', 'aria-current', 'data-status'])

/** Splits what the router's `useLinkProps` returns into the `href` and
 *  `linkProps` an element of the library takes: `link(useLinkProps({ to }))`.
 *  The router's active state is left out, for the screen to mark `current`
 *  itself. The hook runs once per link, so a list of links is a component
 *  each. */
export function link({ href = '', ...props }: ComponentPropsWithRef<'a'>): {
  href: string
  linkProps: LinkProps
} {
  const linkProps = Object.fromEntries(
    Object.entries(props).filter(([name]) => !ACTIVE.has(name)),
  )
  return { href, linkProps }
}

/** A topic's breadcrumb, Topics then the topic: `trail(title)`, the hooks
 *  run for the topic's id before its title has loaded. */
export function useTopicTrail(id: string) {
  const topics = link(useLinkProps({ to: '/topics' }))
  const one = link(
    useLinkProps({ to: '/topics/$topic', params: { topic: id } }),
  )
  return (title: string) => [
    { ...topics, label: 'Topics' },
    { ...one, label: title },
  ]
}

/** Builds links from accessors or lists, where a hook per link cannot run:
 *  `routed(to)` gives the `href` and `linkProps` `link` does, the router
 *  taking a plain click. */
export function useRouted() {
  const router = useRouter()
  return <const O>(options: ValidateNavigateOptions<typeof router, O>) => {
    const to = options as Parameters<typeof router.navigate>[0]
    return {
      href: router.history.createHref(router.buildLocation(to).publicHref),
      linkProps: {
        onClick: (e: MouseEvent<HTMLAnchorElement>) => {
          const plain = !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
          if (e.defaultPrevented || e.button !== 0 || !plain) return
          e.preventDefault()
          void router.navigate(to)
        },
      },
    }
  }
}
