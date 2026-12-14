import {
  useEffect,
  useState,
  type ComponentProps,
  type HTMLAttributes,
  type ReactNode,
} from 'react'
import { Button } from '../input/Button.js'
import { cn } from '../ground/cn.js'
import { Notice } from './Notice.js'

type LoadingStateProps = HTMLAttributes<HTMLDivElement> & {
  label?: ReactNode
  lines?: number
}

/** A placeholder while a view loads: its label over `lines` pulsing bars that
 *  `.still` stops. Once mounted, a hidden status region takes the label from
 *  the visible one, so it is announced, politely, and read once either way. */
export function LoadingState({
  label = 'Loading',
  lines = 3,
  className,
  ...props
}: LoadingStateProps) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return (
    <div className={cn('mc-loading', className)} {...props}>
      <p className="mc-loading-label" aria-hidden={mounted || undefined}>
        {label}
      </p>
      <div role="status" className="mc-loading-status">
        {mounted && label}
      </div>
      <div aria-hidden="true">
        {Array.from({ length: lines }, (_, i) => (
          <div key={i} className="mc-loading-bar" />
        ))}
      </div>
    </div>
  )
}

type EmptyStateProps = Omit<HTMLAttributes<HTMLDivElement>, 'title'> & {
  title?: ReactNode
  /** The one step that fills the view, usually a `Button`: give one wherever
   *  such a step exists. */
  action?: ReactNode
  children: ReactNode
}

/** A view with nothing to show: read in place, so it has no role. */
export function EmptyState({
  title,
  action,
  children,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div className={cn('mc-empty', className)} {...props}>
      {title && <p className="mc-empty-title">{title}</p>}
      {children}
      {action && <div className="mc-empty-action">{action}</div>}
    </div>
  )
}

type ErrorStateProps = Omit<ComponentProps<typeof Notice>, 'tone' | 'role'> & {
  onRetry?: () => void
  retryLabel?: ReactNode
  children: ReactNode
}

/** A view that failed to load: an alert `Notice`, with a retry when
 *  `onRetry` is given. */
export function ErrorState({
  onRetry,
  retryLabel = 'Try again',
  children,
  ...props
}: ErrorStateProps) {
  return (
    <Notice tone="alert" role="alert" {...props}>
      {children}
      {onRetry && (
        <Button
          variant="secondary"
          className="mc-error-retry"
          onClick={onRetry}
        >
          {retryLabel}
        </Button>
      )}
    </Notice>
  )
}
