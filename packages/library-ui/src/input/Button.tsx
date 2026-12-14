import type { ComponentProps } from 'react'
import { cn } from '../ground/cn.js'

type Own = {
  variant?: 'primary' | 'secondary' | 'text' | 'danger' | 'inverse'
  /** `compact` for dense rows and empty states. */
  size?: 'default' | 'compact'
}

type ButtonProps = Own &
  (
    | ({ href?: undefined } & ComponentProps<'button'>)
    | ({ href: string } & ComponentProps<'a'>)
  )

/** An action: Royal Purple solid for the primary, a Charcoal outline for the
 *  secondary, bare text for the third. One primary per view. A solid Garnet
 *  fill, `danger`, marks only a risky action: one that destroys, discards,
 *  revokes or cannot be undone. A white fill, `inverse`, is the action on a
 *  Purple or night ground, where `primary` matches it. `size` `compact` is
 *  for dense rows and empty states. With an `href` it renders a link. The
 *  guidelines' Actions pattern does not bind yet. */
export function Button({
  variant = 'primary',
  size = 'default',
  className,
  ...props
}: ButtonProps) {
  const classes = cn(
    'mc-button',
    `mc-button-${variant}`,
    size === 'compact' && 'mc-button-compact',
    className,
  )
  if (props.href !== undefined) return <a className={classes} {...props} />
  return <button type="button" className={classes} {...props} />
}
