import { useId, type ComponentProps } from 'react'
import { cn } from '../ground/cn.js'
import { KeyIcon } from '../glyphs/icons/KeyIcon.js'

type Own = {
  variant?: 'primary' | 'secondary' | 'text' | 'danger' | 'inverse'
  /** `compact` for dense rows and empty states; `large` for a landing
   *  page's one call to action. */
  size?: 'default' | 'compact' | 'large'
}

type ButtonProps = Own &
  (
    | ({
        href?: undefined
        /** Presses a passkey signature: draws the key mark, says so in its
         *  description, and lights the page's KeyControl on hover and
         *  keyboard focus. */
        signs?: boolean
        /** The description `signs` adds. */
        signsLabel?: string
      } & ComponentProps<'button'>)
    | ({
        href: string
        signs?: undefined
        signsLabel?: undefined
      } & ComponentProps<'a'>)
  )

/** An action: Royal Purple solid for the primary, a Charcoal outline for the
 *  secondary, bare text for the third. One primary per view. A solid Garnet
 *  fill, `danger`, marks only a risky action: one that destroys, discards,
 *  revokes or cannot be undone. A white fill, `inverse`, is the action on a
 *  Purple or night ground, where `primary` matches it. `size` `compact` is
 *  for dense rows and empty states, and `large`, one and a half times the default, for
 *  the one call to action of a landing page. With an `href` it renders a link, which
 *  never signs. With `signs`, a key in its top-end corner marks a press that
 *  makes a passkey signature: its name stays its words, and `signsLabel`
 *  describes it. The guidelines' Actions pattern does not bind yet. */
export function Button({
  variant = 'primary',
  size = 'default',
  signs = false,
  signsLabel = 'Signs with your passkey',
  className,
  ...props
}: ButtonProps) {
  const said = useId()
  const classes = cn(
    'mc-button',
    `mc-button-${variant}`,
    size !== 'default' && `mc-button-${size}`,
    signs && 'mc-button-signs',
    className,
  )
  if (props.href !== undefined) return <a className={classes} {...props} />
  if (!signs) return <button type="button" className={classes} {...props} />
  const { children, 'aria-describedby': described, ...rest } = props
  return (
    <button
      type="button"
      className={classes}
      {...rest}
      aria-describedby={[described, said].filter(Boolean).join(' ')}
    >
      {children}
      <KeyIcon className="mc-button-key" />
      <span id={said} hidden>
        {signsLabel}
      </span>
    </button>
  )
}
