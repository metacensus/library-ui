import { useState, type ComponentProps, type ReactNode } from 'react'
import { cn } from '../ground/cn.js'
import { useShownBusy } from '../ground/busy.js'
import { AlertIcon } from '../glyphs/icons/AlertIcon.js'
import { CheckIcon } from '../glyphs/icons/CheckIcon.js'
import { ProgressIcon } from '../glyphs/icons/ProgressIcon.js'

type StatusLineProps = Omit<ComponentProps<'div'>, 'children'> & {
  state: 'idle' | 'busy' | 'done' | 'failed'
  /** The words: the state, said in a sentence. */
  children: ReactNode
  /** What mends a failure, usually a `Button`; rendered only when `failed`. */
  fix?: ReactNode
}

/** The state of one thing, in words, beside its control. Both live regions are
 *  in the DOM in every state: the words sit in the polite status, and move to
 *  the alert when `failed`. The fix follows them, outside both. A busy line
 *  fades in after `--mc-delay-wait`; once shown, it stays drawn as
 *  `useShownBusy` holds it, while the status already says the next state. */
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
  // A shown wait that ended within its minimum is drawn as it was; a failure
  // is never held back.
  const held = shown && !busy && !failed
  return (
    <div
      className={cn(
        'mc-status-line',
        `mc-status-line-${held ? 'busy' : state}`,
        className,
      )}
      {...props}
    >
      {held && (
        <div aria-hidden="true" className="mc-status-line-words">
          <ProgressIcon className="mc-status-line-spin" />
          <span>{said}</span>
        </div>
      )}
      <div
        role="status"
        className={cn('mc-status-line-words', held && 'mc-status-line-unseen')}
      >
        {!failed && (
          <>
            {state === 'busy' && (
              <ProgressIcon className="mc-status-line-spin" />
            )}
            {state === 'done' && <CheckIcon />}
            <span>{children}</span>
          </>
        )}
      </div>
      <div role="alert" className="mc-status-line-words">
        {failed && (
          <>
            <AlertIcon />
            <span>{children}</span>
          </>
        )}
      </div>
      {failed && fix && <div className="mc-status-line-fix">{fix}</div>}
    </div>
  )
}
