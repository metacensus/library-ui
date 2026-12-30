import {
  useEffect,
  useState,
  type ComponentProps,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from 'react'
import { Button } from '../input/Button.js'
import { Disclosure } from '../input/Disclosure.js'
import { cn } from '../ground/cn.js'
import { Swap } from '../motion/Swap.js'
import { Notice } from './Notice.js'

/** `reserve`, the block size a view holds in every state, so moving between
 *  them, or to its content, does not move the page. */
type Reserve = { reserve?: string }

const reserved = (reserve: string | undefined, style?: CSSProperties) =>
  reserve === undefined ? style : { minBlockSize: reserve, ...style }

type SkeletonProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
  /** `line`, a line of text; `block`, a box such as a card or an image;
   *  `circle`, a photo or a mark. */
  shape?: 'line' | 'block' | 'circle'
  /** Any CSS length; `line` fills its row by default. */
  width?: string
  height?: string
}

/** A placeholder in the shape of what is coming, which reserves its box and
 *  pulses; it holds still under reduced motion. A screen builds a skeleton of
 *  itself from these, inside a `LoadingState` or beside its own status. */
export function Skeleton({
  shape = 'line',
  width,
  height,
  className,
  style,
  ...props
}: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={cn('mc-skeleton', `mc-skeleton-${shape}`, className)}
      style={{ inlineSize: width, blockSize: height, ...style }}
      {...props}
    />
  )
}

/** The wave's place: each piece pulses a step after the one before. */
const at = (i: number) => ({ '--mc-i': i }) as CSSProperties

/** A skeleton of `count` of `shape`. */
function Skeletons({
  shape,
  count,
}: {
  shape: 'lines' | 'rows' | 'cards'
  count: number
}) {
  const each = Array.from({ length: count }, (_, i) => i)
  if (shape === 'rows')
    return (
      <div className="mc-loading-rows">
        {each.map((i) => (
          <div key={i} className="mc-loading-row">
            <Skeleton width="40%" style={at(i)} />
            <Skeleton width="25%" style={at(i)} />
            <Skeleton width="15%" style={at(i)} />
          </div>
        ))}
      </div>
    )
  if (shape === 'cards')
    return (
      <div className="mc-loading-cards">
        {each.map((i) => (
          <Skeleton key={i} shape="block" style={at(i)} />
        ))}
      </div>
    )
  return (
    <div className="mc-loading-lines">
      {each.map((i) => (
        <Skeleton
          key={i}
          width={i === count - 1 && count > 1 ? '60%' : undefined}
          style={at(i)}
        />
      ))}
    </div>
  )
}

type LoadingStateProps = HTMLAttributes<HTMLDivElement> &
  Reserve & {
    label?: ReactNode
    /** What is coming: `lines` of text, table `rows`, or `cards`. */
    shape?: 'lines' | 'rows' | 'cards'
    /** How many; 3 by default. */
    count?: number
    /** After how many ms the label says the wait is long; 8000 by default. */
    slowAfter?: number
    slowLabel?: ReactNode
    /** Sends the request again: a retry shows beside the slow label. */
    onRetry?: () => void
    retryLabel?: ReactNode
  }

/** A view while it loads: a skeleton shaped like what is coming, under its
 *  label, pulsing in a wave. It fades in only past `--mc-delay-wait`, so a fast load
 *  never flashes it. Past `slowAfter` the label says the wait is long, with a
 *  retry where one is given. Once mounted, a hidden status region takes the
 *  label from the visible one, so it is announced, politely, and read once
 *  either way. */
export function LoadingState({
  label = 'Loading',
  shape = 'lines',
  count = 3,
  slowAfter = 8000,
  slowLabel = 'Still loading. This is taking longer than usual.',
  onRetry,
  retryLabel = 'Try again',
  reserve,
  className,
  style,
  ...props
}: LoadingStateProps) {
  const [mounted, setMounted] = useState(false)
  const [slow, setSlow] = useState(false)
  useEffect(() => setMounted(true), [])
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), slowAfter)
    return () => clearTimeout(timer)
  }, [slowAfter])
  const said = slow ? slowLabel : label
  return (
    <div
      className={cn('mc-view-state mc-loading', className)}
      data-state="loading"
      style={reserved(reserve, style)}
      {...props}
    >
      <div className="mc-loading-head">
        <p className="mc-loading-label" aria-hidden={mounted || undefined}>
          <Swap value={slow ? 'slow' : 'loading'}>{said}</Swap>
        </p>
        {slow && onRetry && (
          <Button variant="secondary" size="compact" onClick={onRetry}>
            {retryLabel}
          </Button>
        )}
      </div>
      <div role="status" className="mc-visually-hidden">
        {mounted && said}
      </div>
      <Skeletons shape={shape} count={count} />
    </div>
  )
}

type EmptyStateProps = Omit<HTMLAttributes<HTMLDivElement>, 'title'> &
  Reserve & {
    /** What is missing, "No papers yet". */
    title: ReactNode
    /** A drawn icon from library-ui, shown at 2rem in the neutral ink. */
    glyph?: ReactNode
    /** The one step that fills the view, a primary `Button`: give one
     *  wherever such a step exists. */
    action?: ReactNode
    /** Another way on, a `variant="text"` Button. */
    secondaryAction?: ReactNode
    children?: ReactNode
  }

/** A view with nothing to show, in a dashed region: what is missing, why,
 *  and the step that fills it. Read in place, so it has no role. */
export function EmptyState({
  title,
  glyph,
  action,
  secondaryAction,
  reserve,
  children,
  className,
  style,
  ...props
}: EmptyStateProps) {
  return (
    <div
      className={cn('mc-view-state mc-empty', className)}
      data-state="empty"
      style={reserved(reserve, style)}
      {...props}
    >
      {glyph && <span className="mc-view-state-glyph">{glyph}</span>}
      <p className="mc-view-state-title">{title}</p>
      {children != null && children !== false && (
        <div className="mc-view-state-body">{children}</div>
      )}
      {(action || secondaryAction) && (
        <div className="mc-view-state-actions">
          {action}
          {secondaryAction}
        </div>
      )}
    </div>
  )
}

type ErrorStateProps = Omit<
  ComponentProps<typeof Notice>,
  'tone' | 'role' | 'action' | 'secondaryActions' | 'onDismiss'
> &
  Reserve & {
    /** Sends the request again; a returned promise holds the retry pending
     *  until it settles. */
    onRetry?: () => void | Promise<unknown>
    retryLabel?: string
    /** Its words while the retry runs. */
    retryingLabel?: string
    /** Another way on, a `variant="text"` Button. */
    secondaryAction?: ReactNode
    /** The technical message, behind a closed "Details". */
    details?: ReactNode
    detailsLabel?: ReactNode
    /** What failed, in a sentence. */
    children: ReactNode
  }

/** A view that failed to load: a problem `Notice` with `role="alert"`, which
 *  says what failed and holds the retry, its technical message folded away. */
export function ErrorState({
  title = "This didn't load",
  onRetry,
  retryLabel = 'Try again',
  retryingLabel = 'Trying again',
  secondaryAction,
  details,
  detailsLabel = 'Details',
  reserve,
  children,
  className,
  style,
  ...props
}: ErrorStateProps) {
  const [retrying, setRetrying] = useState(false)
  const retry = () => {
    const result = onRetry?.()
    if (!(result instanceof Promise)) return
    setRetrying(true)
    void result
      .finally(() => setRetrying(false))
      // eslint-disable-next-line no-restricted-syntax -- the caller's promise reports its own failure; this copy only ends the pending state
      .catch(() => {})
  }
  return (
    <Notice
      tone="problem"
      role="alert"
      title={title}
      className={cn('mc-view-state mc-error-state', className)}
      data-state="error"
      style={reserved(reserve, style)}
      action={
        onRetry && (
          <Button
            variant="secondary"
            size="compact"
            state={retrying ? 'pending' : 'idle'}
            pendingLabel={retryingLabel}
            doneLabel={retryLabel}
            onClick={retry}
          >
            {retryLabel}
          </Button>
        )
      }
      secondaryActions={secondaryAction}
      {...props}
    >
      {children}
      {details != null && (
        <Disclosure label={detailsLabel} className="mc-error-details">
          <div className="mc-error-details-body">{details}</div>
        </Disclosure>
      )}
    </Notice>
  )
}
