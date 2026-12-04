import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../foundations/cn.js'
import { AlertIcon } from '../foundations/icons/AlertIcon.js'
import { CheckIcon } from '../foundations/icons/CheckIcon.js'
import { ProgressIcon } from '../foundations/icons/ProgressIcon.js'

type StatusLineProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  state: 'idle' | 'busy' | 'done' | 'failed'
  /** The words: the state, said in a sentence. */
  children: ReactNode
  /** What mends a failure, usually a `Button`; rendered only when `failed`. */
  fix?: ReactNode
}

/** The state of one thing, in words, beside its control. Both live regions are
 *  in the DOM in every state: the words sit in the polite status, and move to
 *  the alert when `failed`. The fix follows them, outside both. */
export function StatusLine({
  state,
  children,
  fix,
  className,
  ...props
}: StatusLineProps) {
  const failed = state === 'failed'
  return (
    <div
      className={cn('mc-status-line', `mc-status-line-${state}`, className)}
      {...props}
    >
      <div role="status" className="mc-status-line-words">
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
