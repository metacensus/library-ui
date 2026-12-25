import { useId, type ComponentProps } from 'react'
import { cn } from '../ground/cn.js'
import type { LinkProps } from '../ground/link.js'
import {
  ButtonBadges,
  describeBadges,
  signs,
  type ButtonBadge,
} from './ButtonBadges.js'

export type { ButtonBadge }

type Own = {
  variant?: 'primary' | 'secondary' | 'text' | 'danger' | 'inverse'
  /** `compact` for dense rows and empty states. */
  size?: 'default' | 'compact'
}

type ButtonProps = Own &
  (
    | ({
        href?: undefined
        /** What a press makes, one badge each, on the button's top edge, the
         *  last at its end corner: `'user-signature'` is a key,
         *  `'org-signature'` two keys on a ring, `'org-seal'` a tied scroll and
         *  `'hash-chain'` a chain. A kind repeats for a press that
         *  makes it more than once. One panel names every badge, on hover
         *  over them, a tap on them or keyboard focus on the button. A
         *  signature lights the page's KeyControl on hover and focus. */
        badges?: readonly ButtonBadge[]
        /** The description the badges add, which says what the press makes;
         *  said from `badges` where absent. */
        badgesLabel?: string
        /** A page that explains the marks, which ends the panel in a link. */
        badgesHref?: string
        /** The link's words. */
        badgesLinkLabel?: string
        /** Read only with `badgesHref`. */
        badgesLinkProps?: LinkProps
        /** The wrapper the badges need round the button: its width, margin,
         *  flex and `align-self` go here, not on `className`. */
        wrapperClassName?: string
      } & ComponentProps<'button'>)
    | ({
        href: string
        badges?: undefined
        badgesLabel?: undefined
        badgesHref?: undefined
        badgesLinkLabel?: undefined
        badgesLinkProps?: undefined
        wrapperClassName?: undefined
      } & ComponentProps<'a'>)
  )

/** An action: Royal Purple solid for the primary, a Charcoal outline for the
 *  secondary, bare text for the third. One primary per view. A solid Garnet
 *  fill, `danger`, marks only a risky action: one that destroys, discards,
 *  revokes or cannot be undone. A white fill, `inverse`, is the action on a
 *  Purple or night ground, where `primary` matches it. `size` `compact` is
 *  for dense rows and empty states. With an `href` it renders a link, which
 *  never makes badges. With `badges`, circles on the top edge show what a
 *  press makes, a key for each signature, an organization's as two keys on a
 *  ring, and a chain for the hash chain; they sit beside the button element,
 *  which keeps its words as its name and is described by what the press makes.
 *  The guidelines' Actions pattern does not bind yet. */
export function Button({
  variant = 'primary',
  size = 'default',
  badges,
  badgesLabel,
  badgesHref,
  badgesLinkLabel = 'About these marks',
  badgesLinkProps,
  wrapperClassName,
  className,
  ...props
}: ButtonProps) {
  const said = useId()
  const marked = badges !== undefined && badges.length > 0
  const classes = cn(
    'mc-button',
    `mc-button-${variant}`,
    size === 'compact' && 'mc-button-compact',
    marked && 'mc-button-marked',
    marked && signs(badges) && 'mc-button-signs',
    className,
  )
  if (props.href !== undefined) return <a className={classes} {...props} />
  if (!marked) return <button type="button" className={classes} {...props} />
  const { children, 'aria-describedby': described, ...rest } = props
  return (
    <ButtonBadges
      badges={badges}
      compact={size === 'compact'}
      href={badgesHref}
      linkLabel={badgesLinkLabel}
      linkProps={badgesLinkProps}
      className={wrapperClassName}
    >
      <button
        type="button"
        className={classes}
        {...rest}
        aria-describedby={[described, said].filter(Boolean).join(' ')}
      >
        {children}
        <span id={said} hidden>
          {badgesLabel ?? describeBadges(badges)}
        </span>
      </button>
    </ButtonBadges>
  )
}
