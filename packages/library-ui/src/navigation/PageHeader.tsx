import type { ReactNode } from 'react'
import { cn } from '../foundations/cn.js'

export type PageHeaderProps = {
  /** The page's one heading. */
  title: ReactNode
  /** 1 by default; 2 only where the page's h1 is elsewhere. */
  level?: 1 | 2
  /** The page's ancestors, outermost first. The page itself is the heading. */
  breadcrumb?: { href: string; label: string }[]
  /** The breadcrumb nav's name. */
  breadcrumbLabel?: string
  /** One StatusChip, beside the title. */
  status?: ReactNode
  /** A sentence on what to do here. */
  description?: ReactNode
  /** Buttons, IconButtons and a Menu, the primary last. */
  actions?: ReactNode
  className?: string
}

/** The top of a task page: where it sits, its one heading, its status, what to
 *  do here and its actions. It renders inside `main`, so its `header` is not
 *  the page's banner, and it sets no outer margin or width. */
export function PageHeader({
  title,
  level = 1,
  breadcrumb,
  breadcrumbLabel = 'Breadcrumb',
  status,
  description,
  actions,
  className,
}: PageHeaderProps) {
  const Heading = `h${level}` as const
  return (
    <header className={cn('mc-page-header', className)}>
      {breadcrumb?.length ? (
        <nav aria-label={breadcrumbLabel} className="mc-page-header-crumbs">
          <ol role="list" className="mc-page-header-crumbs-list">
            {breadcrumb.map(({ href, label }) => (
              <li key={href}>
                <a href={href}>{label}</a>
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <div className="mc-page-header-row">
        <div className="mc-page-header-titles">
          <div className="mc-page-header-title">
            <Heading>{title}</Heading>
            {status}
          </div>
          {description ? (
            <p className="mc-page-header-description">{description}</p>
          ) : null}
        </div>
        {actions ? (
          <div className="mc-page-header-actions">{actions}</div>
        ) : null}
      </div>
    </header>
  )
}
