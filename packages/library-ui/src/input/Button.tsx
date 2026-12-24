import { useId, type ComponentProps, type ReactNode } from 'react'
import { cn } from '../ground/cn.js'
import { CheckIcon } from '../glyphs/icons/CheckIcon.js'
import { KeyIcon } from '../glyphs/icons/KeyIcon.js'
import { ProgressIcon } from '../glyphs/icons/ProgressIcon.js'
import { Swap } from '../motion/Swap.js'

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
 *  ignores presses while keeping focus; `done` draws a check and `doneLabel`.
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
        /** Presses a passkey signature: draws the key mark, says so in its
         *  description, and lights the page's KeyControl on hover and
         *  keyboard focus. */
        signs?: boolean
        /** The description `signs` adds. */
        signsLabel?: string
      } & ComponentProps<'button'>)
    | ({
        href: string
        state?: undefined
        pendingLabel?: undefined
        doneLabel?: undefined
        softDisabled?: undefined
        signs?: undefined
        signsLabel?: undefined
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
 *  never signs and has no state. With `signs`, a key in its top-end corner
 *  marks a press that makes a passkey signature: its name stays its words,
 *  and `signsLabel` describes it. */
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
  signs = false,
  signsLabel = 'Signs with your passkey',
  className,
  children,
  ...props
}: ButtonProps) {
  const said = useId()
  const classes = cn(
    'mc-button',
    `mc-button-${variant}`,
    danger && 'mc-button-danger',
    size !== 'default' && `mc-button-${size}`,
    (icon != null || state !== undefined) && 'mc-button-icon-start',
    iconEnd != null && 'mc-button-icon-end',
    signs && 'mc-button-signs',
    className,
  )
  const plain = (
    <>
      {glyph(icon)}
      {children}
      {glyph(iconEnd, true)}
    </>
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
  // The live row over a hidden copy of each state's, so the button keeps the
  // widest one's width.
  const body =
    state === undefined ? (
      plain
    ) : (
      <span className="mc-button-body">
        <span className="mc-button-row">
          <Swap value={state} effect="blur">
            {glyph(glyphs[state])}
          </Swap>
          <Swap value={state} effect="fade">
            {words[state]}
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
  const inert = pending || softDisabled
  const { onClick, 'aria-describedby': described, ...rest } = props
  return (
    <button
      type="button"
      className={classes}
      {...rest}
      aria-disabled={inert ? true : rest['aria-disabled']}
      aria-busy={pending || undefined}
      aria-describedby={
        signs ? [described, said].filter(Boolean).join(' ') : described
      }
      // A press ignored keeps focus where `disabled` would drop it to the
      // body, and stops the submit a submit button would send.
      onClick={(event) => {
        if (inert) event.preventDefault()
        else onClick?.(event)
      }}
    >
      {body}
      {signs && (
        <>
          <KeyIcon className="mc-button-key" />
          <span id={said} hidden>
            {signsLabel}
          </span>
        </>
      )}
    </button>
  )
}
