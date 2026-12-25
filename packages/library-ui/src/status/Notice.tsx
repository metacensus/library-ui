import type { ComponentProps, ReactNode } from 'react'
import { AlertIcon } from '../glyphs/icons/AlertIcon.js'
import { CheckIcon } from '../glyphs/icons/CheckIcon.js'
import { InfoIcon } from '../glyphs/icons/InfoIcon.js'
import { cn } from '../ground/cn.js'

type NoticeProps = ComponentProps<'div'> & {
  title?: ReactNode
  tone?: 'alert' | 'info' | 'success'
}

/** Each tone's glyph, so the tone is told by shape as well as colour. */
const GLYPH = { alert: AlertIcon, info: InfoIcon, success: CheckIcon }

/** A callout: a tint fill at full width, led by its tone's glyph. The
 *  guidelines' Callout pattern does not bind yet. */
export function Notice({
  title,
  tone = 'alert',
  children,
  className,
  ...props
}: NoticeProps) {
  const Glyph = GLYPH[tone]
  return (
    <div
      role="note"
      className={cn(
        'mc-notice',
        tone === 'info' && 'mc-notice-info',
        tone === 'success' && 'mc-notice-success',
        className,
      )}
      {...props}
    >
      <Glyph />
      <div className="mc-notice-body">
        {title && <p className="mc-notice-title">{title}</p>}
        {children}
      </div>
    </div>
  )
}
