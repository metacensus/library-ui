import { useId, type ComponentProps, type ReactNode } from 'react'
import { cn } from '../ground/cn.js'
import { useShownBusy } from '../ground/busy.js'
import { CheckIcon } from '../glyphs/icons/CheckIcon.js'
import { ProgressIcon } from '../glyphs/icons/ProgressIcon.js'
import type { LinkProps } from '../ground/link.js'
import { Swap } from '../motion/Swap.js'
import {
  ButtonBadges,
  describeBadges,
  signs,
  type ButtonBadge,
} from './ButtonBadges.js'

export type { ButtonBadge }

type Own = {
  /** How loud: `primary`, a solid fill, one per view; `secondary`, an outline;
   *  `text`, bare words; `inverse`, the solid on a Purple or night ground. */
  variant?: 'primary' | 'secondary' | 'text' | 'inverse'
  /** What kind: an action that destroys, discards, revokes or cannot be
   *  undone, in Garnet: a solid on `primary`, for a destructive step's
   *  confirm; an outline and ink on `secondary`, for a bar; ink on `text`. */
  danger?: boolean
  /** `compact` for dense rows and empty states; `large` for a landing
   *  page's one call to action. */
  size?: 'default' | 'compact' | 'large'
  /** Decoration before the words, at 1.25em; the words name the button. */
  icon?: ReactNode
  /** Decoration after the words. */
  iconEnd?: ReactNode
}

/** An action under way: `pending` draws a spinner and `pendingLabel`, and
 *  ignores presses while keeping focus, as `aria-busy` with no `state` does;
 *  `done` draws a check and `doneLabel`. The spinner and its words draw once
 *  the wait lasts `--mc-delay-wait`, and once drawn stay at least 500 ms
 *  (`useShownBusy`); `aria-busy` and the ignored press follow `state` at once.
 *  Each state swaps in place, the button as wide as its widest state. */
type Async =
  | { state?: undefined; pendingLabel?: undefined; doneLabel?: undefined }
  | {
      state: 'idle' | 'pending' | 'done'
      pendingLabel: string
      doneLabel: string
    }

export type ButtonProps = Own &
  (
    | (Async & {
        href?: undefined
        /** Disabled to the eye and to a press, but focusable, so a reader
         *  reaches it and the reason its `aria-describedby` names. */
        softDisabled?: boolean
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
        state?: undefined
        pendingLabel?: undefined
        doneLabel?: undefined
        softDisabled?: undefined
        badges?: undefined
        badgesLabel?: undefined
        badgesHref?: undefined
        badgesLinkLabel?: undefined
        badgesLinkProps?: undefined
        wrapperClassName?: undefined
      } & ComponentProps<'a'>)
  )

const STATES = ['idle', 'pending', 'done'] as const

const glyph = (drawn: ReactNode, end = false) =>
  drawn != null && (
    <span
      aria-hidden="true"
      className={end ? 'mc-button-glyph-end' : 'mc-button-glyph'}
    >
      {drawn}
    </span>
  )

/** An action, its emphasis set by `variant` and its intent by `danger`, so a
 *  bar never holds two solid fills. `size` `compact` is for dense rows and
 *  empty states, and `large`, one and a half times the default, for the one
 *  call to action of a landing page. With an `href` it renders a link, which
 *  never makes badges and has no state. With `badges`, circles on the top
 *  edge show what a press makes, a key for each signature, an organization's
 *  as two keys on a ring, and a chain for the hash chain; they sit beside the
 *  button element, which keeps its words as its name and is described by what
 *  the press makes. */
export function Button({
  variant = 'primary',
  danger = false,
  size = 'default',
  icon,
  iconEnd,
  state,
  pendingLabel,
  doneLabel,
  softDisabled = false,
  badges,
  badgesLabel,
  badgesHref,
  badgesLinkLabel = 'About these marks',
  badgesLinkProps,
  wrapperClassName,
  className,
  children,
  ...props
}: ButtonProps) {
  const said = useId()
  const shown = useShownBusy(state === 'pending')
  const marked = badges !== undefined && badges.length > 0
  const classes = cn(
    'mc-button',
    `mc-button-${variant}`,
    danger && 'mc-button-danger',
    size !== 'default' && `mc-button-${size}`,
    (icon != null || state !== undefined) && 'mc-button-icon-start',
    iconEnd != null && 'mc-button-icon-end',
    marked && 'mc-button-marked',
    marked && signs(badges) && 'mc-button-signs',
    className,
  )
  // Busy through `aria-busy` alone: one box round the words and glyphs,
  // which moves aside for the spinner.
  const busy =
    state === undefined &&
    (props['aria-busy'] === true || props['aria-busy'] === 'true')
  const glyphed = (
    <>
      {glyph(icon)}
      {children}
      {glyph(iconEnd, true)}
    </>
  )
  const plain = busy ? (
    <span className="mc-button-label">{glyphed}</span>
  ) : (
    glyphed
  )
  if (props.href !== undefined)
    return (
      <a className={classes} {...props}>
        {plain}
      </a>
    )

  const glyphs = {
    idle: icon,
    pending: <ProgressIcon className="mc-button-spin" />,
    done: <CheckIcon />,
  }
  const words = { idle: children, pending: pendingLabel, done: doneLabel }
  // What is drawn lags `state` through the wait's delay and minimum.
  const drawn = shown
    ? 'pending'
    : state === 'pending' || state === undefined
      ? 'idle'
      : state
  // The live row over a hidden copy of each state's, so the button keeps the
  // widest one's width.
  const body =
    state === undefined ? (
      plain
    ) : (
      <span className="mc-button-body">
        <span className="mc-button-row">
          <Swap value={drawn} effect="blur">
            {glyph(glyphs[drawn])}
          </Swap>
          <Swap value={drawn} effect="fade">
            {words[drawn]}
          </Swap>
          {glyph(iconEnd, true)}
        </span>
        {STATES.map((each) => (
          <span
            key={each}
            aria-hidden="true"
            className="mc-button-row mc-button-reserve"
          >
            {glyph(glyphs[each])}
            {words[each]}
            {glyph(iconEnd, true)}
          </span>
        ))}
      </span>
    )

  const pending = state === 'pending'
  const inert = pending || softDisabled || busy
  const { onClick, 'aria-describedby': described, ...rest } = props
  const button = (
    <button
      type="button"
      className={classes}
      {...rest}
      aria-disabled={inert ? true : rest['aria-disabled']}
      aria-busy={pending || rest['aria-busy'] || undefined}
      aria-describedby={
        marked ? [described, said].filter(Boolean).join(' ') : described
      }
      // A press ignored keeps focus where `disabled` would drop it to the
      // body, and stops the submit a submit button would send.
      onClick={(event) => {
        if (inert) event.preventDefault()
        else onClick?.(event)
      }}
    >
      {body}
      {marked && (
        <span id={said} hidden>
          {badgesLabel ?? describeBadges(badges)}
        </span>
      )}
    </button>
  )
  if (!marked) return button
  return (
    <ButtonBadges
      badges={badges}
      compact={size === 'compact'}
      href={badgesHref}
      linkLabel={badgesLinkLabel}
      linkProps={badgesLinkProps}
      className={wrapperClassName}
    >
      {button}
    </ButtonBadges>
  )
}
