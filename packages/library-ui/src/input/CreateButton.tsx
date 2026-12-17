import type { ReactNode } from 'react'
import { cn } from '../ground/cn.js'
import type { LinkProps } from '../ground/link.js'
import { PlusIcon } from '../glyphs/icons/PlusIcon.js'

type CreateButtonProps = {
  /** The words, "New person": shown from 36rem of viewport width, and its
   *  accessible name at every width. */
  label: string
  /** Drawn before the label; `PlusIcon` by default. Decoration: the label
   *  names it. */
  icon?: ReactNode
  /** On the fixed control. */
  className?: string
} & (
  | { onPress: () => void; href?: undefined; linkProps?: undefined }
  | { href: string; linkProps?: LinkProps; onPress?: undefined }
)

/** A page's create action, fixed at the viewport's bottom-end corner as a
 *  rounded square, its words beside a plus; the icon alone below 36rem. Render
 *  it once, last in the page's main content, and not inside an element that
 *  sets `container-type`, `transform` or `contain`. It leaves room at the
 *  page's foot, and hides under a modal `Dialog`, an open end-side `Drawer`,
 *  and any open `Drawer` under 40rem of viewport width. With `href` it renders
 *  a link. */
export function CreateButton({
  label,
  icon = <PlusIcon />,
  className,
  onPress,
  href,
  linkProps,
}: CreateButtonProps) {
  const classes = cn('mc-create-button-action', className)
  const inside = (
    <>
      <span aria-hidden="true" className="mc-create-button-icon">
        {icon}
      </span>
      <span className="mc-create-button-label">{label}</span>
    </>
  )
  return (
    <div className="mc-create-button">
      {href !== undefined ? (
        <a {...linkProps} href={href} className={classes}>
          {inside}
        </a>
      ) : (
        <button type="button" className={classes} onClick={onPress}>
          {inside}
        </button>
      )}
    </div>
  )
}
