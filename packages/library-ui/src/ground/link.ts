import type { AnchorHTMLAttributes } from 'react'

/** A link's attributes less its `href`, `className` and children, as a client
 *  router's `useLinkProps` returns them. An element spreads them onto its
 *  anchor first, so its own win. A router's active state goes to the
 *  element's `current`, which wins; where `current` is unset, an element that
 *  marks its current link passes an `aria-current` here through to the anchor. */
export type LinkProps = Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  'href' | 'children' | 'className'
>
