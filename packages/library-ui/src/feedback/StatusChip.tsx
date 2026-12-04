import type { HTMLAttributes } from 'react'
import { cn } from '../foundations/cn.js'
import { AlertIcon } from '../foundations/icons/AlertIcon.js'
import { CheckIcon } from '../foundations/icons/CheckIcon.js'
import { CloseIcon } from '../foundations/icons/CloseIcon.js'
import { icon } from '../foundations/icons/icon.js'
import { MinusIcon } from '../foundations/icons/MinusIcon.js'
import type { Tone } from '../foundations/tone.js'

export type { Tone }

// Private: the exported ProgressIcon is a spinner arc (StatusLine's busy), and a
// static state chip should not look like a spinner, so no exported icon fits.
const ClockIcon = icon('ClockIcon', 'Lucide clock', [
  'M12 6v6l4 2',
  'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
])

const GLYPH = {
  positive: CheckIcon,
  progress: ClockIcon,
  caution: AlertIcon,
  problem: CloseIcon,
  neutral: MinusIcon,
} as const satisfies Record<Tone, unknown>

type StatusChipProps = Omit<
  HTMLAttributes<HTMLSpanElement>,
  'children' | 'aria-label' | 'aria-labelledby'
> & {
  tone: Tone
  /** The state, in words: the chip's only accessible text. */
  children: string
}

/** One state said in words, with its tone's drawn glyph in the tone's fill
 *  and ink. The glyph is decoration; the colour never carries the state. */
export function StatusChip({
  tone,
  children,
  className,
  ...props
}: StatusChipProps) {
  const Glyph = GLYPH[tone]
  return (
    <span
      className={cn('mc-status-chip', `mc-status-chip-${tone}`, className)}
      {...props}
    >
      <Glyph />
      {children}
    </span>
  )
}
