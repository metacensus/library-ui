import type { ComponentProps, ReactNode } from 'react'
import { Button } from '../Button.js'
import { cn } from '../../ground/cn.js'
import { Tooltip } from './Tooltip.js'

type Own = {
  /** A drawn icon from library-ui. */
  icon: ReactNode
  label: string
  /** Makes it a toggle, with `aria-pressed`; the label stays. A link is
   *  not a toggle: with an `href` it carries no `aria-pressed`. */
  pressed?: boolean
  variant?: 'secondary' | 'text'
}

type Rest<P> = P extends unknown
  ? Omit<
      P,
      | keyof Own
      | 'children'
      | 'aria-label'
      | 'aria-pressed'
      | 'size'
      | 'badges'
      | 'badgesLabel'
      | 'badgesHref'
      | 'badgesLinkLabel'
      | 'badgesLinkProps'
      | 'wrapperClassName'
    >
  : never

/** A `Button` showing only an icon, whose `label` is its name and the
 *  `Tooltip` shown over it. It never carries the primary or a risky action,
 *  which need words. */
export function IconButton({
  icon,
  label,
  pressed,
  variant = 'secondary',
  className,
  ...props
}: Own & Rest<ComponentProps<typeof Button>>) {
  return (
    <Tooltip label={label}>
      <Button
        {...props}
        variant={variant}
        aria-pressed={props.href === undefined ? pressed : undefined}
        className={cn('mc-icon-button', className)}
      >
        {icon}
      </Button>
    </Tooltip>
  )
}
