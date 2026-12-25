import type { ComponentProps, ReactNode } from 'react'
import { Button } from '../Button.js'
import { cn } from '../../ground/cn.js'
import { Swap } from '../../motion/Swap.js'
import { Tooltip } from './Tooltip.js'

type Own = {
  /** A drawn icon from library-ui. */
  icon: ReactNode
  label: string
  /** Makes it a toggle, with `aria-pressed`; the label stays. A link is
   *  not a toggle: with an `href` it carries no `aria-pressed`. */
  pressed?: boolean
  /** The icon while `pressed`, such as the filled form of an outline icon;
   *  it blurs in over `icon`. */
  pressedIcon?: ReactNode
  variant?: 'secondary' | 'text'
  /** As `Tooltip`'s. */
  shortcut?: string
}

type Rest<P> = P extends unknown
  ? Omit<
      P,
      | keyof Own
      | 'children'
      | 'aria-label'
      | 'aria-pressed'
      | 'size'
      | 'iconEnd'
      | 'danger'
      | 'state'
      | 'pendingLabel'
      | 'doneLabel'
      | 'badges'
      | 'badgesLabel'
      | 'badgesHref'
      | 'badgesLinkLabel'
      | 'badgesLinkProps'
      | 'wrapperClassName'
    >
  : never

/** A `Button` showing only an icon, in its `icon` slot, whose `label` is its
 *  name and the `Tooltip` shown over it. It never carries the primary or a
 *  risky action, which need words. */
export function IconButton({
  icon,
  label,
  pressed,
  pressedIcon,
  variant = 'secondary',
  shortcut,
  className,
  ...props
}: Own & Rest<ComponentProps<typeof Button>>) {
  const toggle = props.href === undefined ? pressed : undefined
  return (
    <Tooltip label={label} shortcut={shortcut}>
      <Button
        {...props}
        variant={variant}
        aria-pressed={toggle}
        icon={
          pressedIcon != null && toggle !== undefined ? (
            <Swap value={toggle ? 'pressed' : 'rest'} effect="blur">
              {toggle ? pressedIcon : icon}
            </Swap>
          ) : (
            icon
          )
        }
        className={cn('mc-icon-button', className)}
      />
    </Tooltip>
  )
}
