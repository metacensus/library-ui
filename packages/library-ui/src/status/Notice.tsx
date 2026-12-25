import { useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { CloseIcon } from '../glyphs/icons/CloseIcon.js'
import { cn } from '../ground/cn.js'
import { Button } from '../input/Button.js'
import { TONE_GLYPH } from './toneGlyph.js'

type NoticeProps = Omit<ComponentProps<'div'>, 'title'> & {
  title?: ReactNode
  /** `info` by default; `caution` for what holds or wants another look,
   *  `problem` for what failed. */
  tone?: 'info' | 'positive' | 'caution' | 'problem'
  /** The next step, a compact `Button`, first in the action row. */
  action?: ReactNode
  /** Its alternatives, compact `variant="text"` Buttons, after it. */
  secondaryActions?: ReactNode
  /** Draws a close control at the top end, named `dismissLabel`; called once
   *  the Notice has faded out, to remove it. */
  onDismiss?: () => void
  dismissLabel?: string
}

/** A callout in its tone's tint, with a bar in the tone's ink at its inline
 *  start, led by the tone's glyph on the title's line: the title, the body,
 *  then a row holding the next step. */
export function Notice({
  title,
  tone = 'info',
  action,
  secondaryActions,
  onDismiss,
  dismissLabel = 'Dismiss',
  children,
  className,
  onAnimationEnd,
  ...props
}: NoticeProps) {
  const Glyph = TONE_GLYPH[tone]
  const [leaving, setLeaving] = useState(false)
  const gone = useRef(false)
  const leave = () => {
    if (gone.current) return
    gone.current = true
    onDismiss?.()
  }
  return (
    <div
      role="note"
      className={cn('mc-notice', `mc-notice-${tone}`, className)}
      data-leaving={leaving || undefined}
      onAnimationEnd={(event) => {
        onAnimationEnd?.(event)
        if (leaving && event.target === event.currentTarget) leave()
      }}
      {...props}
    >
      <span className="mc-notice-glyph">
        <Glyph />
      </span>
      {title && <p className="mc-notice-title mc-type-label">{title}</p>}
      {children != null && children !== false && (
        <div className="mc-notice-body mc-type-body">{children}</div>
      )}
      {(action || secondaryActions) && (
        <div className="mc-notice-actions">
          {action}
          {secondaryActions}
        </div>
      )}
      {onDismiss && (
        <Button
          variant="text"
          icon={<CloseIcon />}
          aria-label={dismissLabel}
          className="mc-icon-button mc-notice-dismiss"
          onClick={(event) => {
            const notice = event.currentTarget.closest('.mc-notice')!
            setLeaving(true)
            // A fade that runs nothing, as none does after a key, ends no
            // animation: it goes at once.
            requestAnimationFrame(() => {
              if (notice.getAnimations().length === 0) leave()
            })
          }}
        />
      )}
    </div>
  )
}
