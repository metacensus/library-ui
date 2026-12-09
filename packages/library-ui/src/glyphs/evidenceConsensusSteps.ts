/**
 * The footer lockup's timeline: what is on screen at any point in its run.
 *
 *   0 .. MORPH          the mark gathers into the arrow, the words resolve
 *   .. WORDS_OUT_AT     a held beat — long enough to read the sentence
 *   .. RESOLVE_AT       the words go, leaving the arrow alone
 *   .. RUN_MS           the arrow falls back into the mark and slides to the
 *                       head of the line; a beat later the wordmark arrives,
 *                       settling just after the mark does
 *
 * Everything visible is a pure function of one number, so the sequence can be
 * asserted without a browser, a clock, or a React tree.
 */

export const MORPH_MS = 1800
const HOLD_MS = 900
const WORDS_OUT_MS = 500
/** The reversal and the slide, which share one window: they are one move. */
export const RESOLVE_MS = 800
/** Long enough that the mark is nearly home when the name starts, so the name
    reads as what closes the sequence rather than as part of the move. */
const WORDMARK_DELAY_MS = 600
const WORDMARK_MS = 700

export const WORDS_OUT_AT = MORPH_MS + HOLD_MS
export const RESOLVE_AT = WORDS_OUT_AT + WORDS_OUT_MS
export const WORDMARK_AT = RESOLVE_AT + WORDMARK_DELAY_MS
export const RUN_MS = Math.max(
  RESOLVE_AT + RESOLVE_MS,
  WORDMARK_AT + WORDMARK_MS,
)

const clamp01 = (t: number) => Math.min(1, Math.max(0, t))
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a))
const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
/* The wordmark fades on `easeOut` rather than `easeInOut`: an eased-in start on
   top of a deliberate delay reads as a longer wait than the one that was
   chosen, so the delay stops being legible as a beat. */
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)

const leadingWordOpacity = (p: number) => easeOut(seg(p, 0, 0.35))
const trailingWordOpacity = (p: number) => easeOut(seg(p, 0.7, 1))

export type LockupFrame = {
  /** 0 = the mark, 1 = the arrow. What `LogoArrowMorph` is handed. */
  mark: number
  evidence: number
  consensus: number
  /** The wordmark's opacity — held back a beat behind `slide`. */
  logo: number
  /** Fraction of the slide home travelled. Shares the reversal's window. */
  slide: number
}

/** Every value at `elapsed` ms; clamps rather than extrapolating. */
export function derive(elapsed: number): LockupFrame {
  const t = Math.min(RUN_MS, Math.max(0, elapsed))

  const morphIn = clamp01(t / MORPH_MS)
  const resolve = easeInOut(seg(t, RESOLVE_AT, RESOLVE_AT + RESOLVE_MS))
  const wordmark = easeOut(seg(t, WORDMARK_AT, WORDMARK_AT + WORDMARK_MS))
  const wordsOut = 1 - easeInOut(seg(t, WORDS_OUT_AT, RESOLVE_AT))

  return {
    // Forward into the arrow, then back to the mark it started as.
    mark: morphIn * (1 - resolve),
    evidence: leadingWordOpacity(morphIn) * wordsOut,
    consensus: trailingWordOpacity(morphIn) * wordsOut,
    logo: wordmark,
    slide: resolve,
  }
}
