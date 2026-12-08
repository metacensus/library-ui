import type { AnchorHTMLAttributes } from 'react'

/** A link's attributes less its `href`, `className` and children, as a client
 *  router's `useLinkProps` returns them. An element spreads them onto its
 *  anchor first, so its own win. A router's active state goes to the
 *  element's `current`, not through an `aria-current` here. */
export type LinkProps = Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  'href' | 'children' | 'className'
>
