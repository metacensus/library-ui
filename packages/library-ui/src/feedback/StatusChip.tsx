import type { HTMLAttributes } from 'react'
import { cn } from '../foundations/cn.js'
import { CheckIcon } from '../foundations/icons/CheckIcon.js'
import { CloseIcon } from '../foundations/icons/CloseIcon.js'
import { icon } from '../foundations/icons/icon.js'
import type { Tone } from '../foundations/tone.js'

export type { Tone }

const ClockIcon = icon('ClockIcon', 'Lucide clock', [
  'M12 6v6l4 2',
  'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
])
const TriangleAlertIcon = icon('TriangleAlertIcon', 'Lucide triangle-alert', [
  'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3',
  'M12 9v4',
  'M12 17h.01',
])
const MinusIcon = icon('MinusIcon', 'Lucide minus', ['M5 12h14'])

const GLYPH = {
  positive: CheckIcon,
  progress: ClockIcon,
  caution: TriangleAlertIcon,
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
