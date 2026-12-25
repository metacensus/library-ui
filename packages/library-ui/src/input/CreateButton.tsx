import type { ReactNode } from 'react'
import { cn } from '../ground/cn.js'
import type { LinkProps } from '../ground/link.js'
import { PlusIcon } from '../glyphs/icons/PlusIcon.js'
import { Button } from './Button.js'

type CreateButtonProps = {
  /** The words, "New person": shown from 48rem of viewport width, and its
   *  accessible name at every width. */
  label: string
  /** Drawn before the label; `PlusIcon` by default. Decoration: the label
   *  names it. */
  icon?: ReactNode
  /** On the button or link. */
  className?: string
} & (
  | { onPress: () => void; href?: undefined; linkProps?: undefined }
  | { href: string; linkProps?: LinkProps; onPress?: undefined }
)

/** A page's create action, rendered in its `PageHeader`'s actions. From 48rem
 *  of viewport it is a primary `Button` there, its plus before its words;
 *  below, the same element docks to the viewport's bottom-end corner as a
 *  round button showing the plus alone, in the thumb's reach, and leaves room
 *  at the page's foot. It hides under a modal `Dialog`, an open end-side
 *  `Drawer`, and any open `Drawer` under 40rem of viewport width. With `href`
 *  it renders a link. */
export function CreateButton({
  label,
  icon = <PlusIcon />,
  className,
  onPress,
  href,
  linkProps,
}: CreateButtonProps) {
  const classes = cn('mc-create-button-action', className)
  const words = <span className="mc-create-button-label">{label}</span>
  return (
    <span className="mc-create-button">
      {href !== undefined ? (
        <Button {...linkProps} href={href} icon={icon} className={classes}>
          {words}
        </Button>
      ) : (
        <Button icon={icon} className={classes} onClick={onPress}>
          {words}
        </Button>
      )}
    </span>
  )
}
