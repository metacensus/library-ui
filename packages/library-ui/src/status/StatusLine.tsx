import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../ground/cn.js'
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
 *  follows them, outside both. */
export function StatusLine({
  state,
  children,
  fix,
  className,
  ...props
}: StatusLineProps) {
  const failed = state === 'failed'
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
      className={cn('mc-status-line', `mc-status-line-${state}`, className)}
      {...props}
    >
      <span className="mc-status-line-words">
        {state !== 'idle' && (
          <Swap value={state} effect="blur" className="mc-status-line-glyph">
            {GLYPH[state]}
          </Swap>
        )}
        <span role="status">{!failed && words}</span>
        <span role="alert">{failed && words}</span>
      </span>
      {failed && fix && <div className="mc-status-line-fix">{fix}</div>}
    </div>
  )
}
