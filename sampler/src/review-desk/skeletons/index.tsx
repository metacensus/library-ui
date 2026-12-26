import { cn, Skeleton } from '@metacensus/library-ui'
import './skeletons.css'

// The pieces a route's pendingComponent builds its screen's shape from, inside
// a `Screen id="pending"`, each in the boxes the loaded screen fills, so
// nothing moves as it lands. Table rows and a card grid are LoadingState's
// own `shape`s, which also say that the screen is loading; the pieces here
// are drawn only.

/** A PageHeader: a crumb where the screen has one, its title on the
 *  heading's line, and the description's line. */
export function HeaderSkeleton({
  crumb,
  description = true,
}: {
  crumb?: boolean
  description?: boolean
}) {
  return (
    <div className="mc-page-header" aria-hidden="true">
      {crumb && (
        <div className="mc-page-header-crumbs-list mc-type-caption">
          <Skeleton width="6rem" className="review-desk-skeleton-text" />
        </div>
      )}
      <div className="mc-page-header-row">
        <div
          className="mc-type-display review-desk-skeleton-title"
          data-skeleton="title"
        >
          <Skeleton width="min(14ch, 100%)" />
        </div>
      </div>
      {description && (
        <div className="mc-page-header-description">
          <Skeleton
            width="min(32rem, 100%)"
            className="review-desk-skeleton-text"
          />
        </div>
      )}
    </div>
  )
}

/** A bar of tab links, `count` of them, on the bar's hairline. */
export function TabsSkeleton({ count }: { count: number }) {
  return (
    <div className="mc-tab-links review-desk-skeleton-tabs" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i}>
          <Skeleton width="5rem" className="review-desk-skeleton-text" />
        </span>
      ))}
    </div>
  )
}

/** A review layout's two panes, side by side, stacked on a narrow screen,
 *  at the height the loaded layout takes. */
export function SplitSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn('review-desk-skeleton-split', className)}
      aria-hidden="true"
    >
      <Skeleton shape="block" />
      <Skeleton shape="block" />
    </div>
  )
}
