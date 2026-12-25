import { AlertIcon } from '../glyphs/icons/AlertIcon.js'
import { CheckIcon } from '../glyphs/icons/CheckIcon.js'
import { icon } from '../glyphs/icons/icon.js'
import { InfoIcon } from '../glyphs/icons/InfoIcon.js'
import { MinusIcon } from '../glyphs/icons/MinusIcon.js'
import type { Tone } from '../ground/tone.js'

// Private: the exported ProgressIcon is a spinner arc (a busy state), and a
// static state should not look like a spinner, so no exported icon fits.
const ClockIcon = icon('ClockIcon', 'Lucide clock', [
  'M12 6v6l4 2',
  'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
])

// Private: a stop sign, so problem is told from caution's triangle by shape.
const ProblemIcon = icon('ProblemIcon', 'Lucide octagon-alert', [
  'M12 16h.01',
  'M12 8v4',
  'M15.312 2a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586l-4.688-4.688A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2z',
])

/** A tone a glyph tells: the five of `Tone`, and `info`, a word with no
 *  judgement in it. */
export type GlyphTone = Tone | 'info'

/** Each tone's one glyph, so StatusChip, Notice, Toast and StatusLine tell a
 *  tone by the same shape as well as by colour. Internal. */
export const TONE_GLYPH = {
  positive: CheckIcon,
  progress: ClockIcon,
  caution: AlertIcon,
  problem: ProblemIcon,
  neutral: MinusIcon,
  info: InfoIcon,
} as const satisfies Record<GlyphTone, unknown>
