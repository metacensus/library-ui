import type { HTMLAttributes } from 'react'
import { cn } from '../ground/cn.js'
import type { Tone } from '../ground/tone.js'
import { TONE_GLYPH } from './toneGlyph.js'

export type { Tone }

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
  const Glyph = TONE_GLYPH[tone]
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
