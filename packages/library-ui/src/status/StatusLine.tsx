import { useState, type ComponentProps, type ReactNode } from 'react'
import { cn } from '../ground/cn.js'
import { useShownBusy } from '../ground/busy.js'
import { ProgressIcon } from '../glyphs/icons/ProgressIcon.js'
import { Swap } from '../motion/Swap.js'
import { TONE_GLYPH } from './toneGlyph.js'

type StatusLineProps = Omit<ComponentProps<'div'>, 'children'> & {
  state: 'idle' | 'busy' | 'done' | 'failed'
  /** The words: the state, said in a sentence. */
  children: ReactNode
  /** What mends a failure, usually a `Button`; rendered only when `failed`. */
  fix?: ReactNode
}

const GLYPH = {
  idle: null,
  busy: <ProgressIcon className="mc-status-line-spin" />,
  done: <TONE_GLYPH.positive />,
  failed: <TONE_GLYPH.problem />,
}

/** The state of one thing, in words, beside its control. Its glyph blurs from
 *  one state's to the next in place, and its words cross in one box. Both
 *  live regions are in the DOM in every state: the words sit in the polite
 *  status, and move to the alert when `failed`, whose band fades in. The fix
 *  follows them, outside both. A busy line fades in past `--mc-delay-wait`;
 *  once shown, it stays drawn as `useShownBusy` holds it, while the status
 *  already says the next state, whose words cross in when the hold ends. A
 *  failure is never held back. */
export function StatusLine({
  state,
  children,
  fix,
  className,
  ...props
}: StatusLineProps) {
  const failed = state === 'failed'
  const busy = state === 'busy'
  const shown = useShownBusy(busy)
  const [said, setSaid] = useState<ReactNode>(null)
  if (busy && said !== children) setSaid(children)
  const held = shown && !busy && !failed
  // Whether a hold has ended since the line was last busy: the status then
  // fades in as the held copy fades out. It stays set after the release, so
  // the release class stays, without replaying, until the next busy.
  const [heldOnce, setHeldOnce] = useState(false)
  if (held !== heldOnce && (held || busy)) setHeldOnce(held)
  const drawn = held ? 'busy' : state
  const words = (
    <Swap
      value={typeof children === 'string' ? `${state} ${children}` : state}
      className="mc-status-line-said"
    >
      {children}
    </Swap>
  )
  return (
    <div
      className={cn('mc-status-line', `mc-status-line-${drawn}`, className)}
      {...props}
    >
      <span className="mc-status-line-words">
        {drawn !== 'idle' && (
          <Swap value={drawn} effect="blur" className="mc-status-line-glyph">
            {GLYPH[drawn]}
          </Swap>
        )}
        <span className="mc-status-line-cell">
          <span
            role="status"
            className={
              held
                ? 'mc-status-line-holding'
                : heldOnce
                  ? 'mc-status-line-released'
                  : undefined
            }
          >
            {!failed && words}
          </span>
          <span aria-hidden="true" className="mc-status-line-held">
            <Swap value={held ? 'held' : 'free'}>{held && said}</Swap>
          </span>
        </span>
        <span role="alert">{failed && words}</span>
      </span>
      {failed && fix && <div className="mc-status-line-fix">{fix}</div>}
    </div>
  )
}
