import type { ReactNode } from 'react'
import { cn } from '../ground/cn.js'
import type { LinkProps } from '../ground/link.js'
import { icon } from '../glyphs/icons/icon.js'

const ChevronDownIcon = icon('ChevronDownIcon', 'Lucide chevron-down', [
  'm6 9 6 6 6-6',
])
const ArrowRightIcon = icon('ArrowRightIcon', 'Lucide arrow-right', [
  'M5 12h14',
  'm12 5 7 7-7 7',
])

type CardSlots = {
  title: ReactNode
  /** The heading level the page's outline needs: a card never guesses it. */
  level: 2 | 3 | 4 | 5 | 6
  /** Who, when, where. */
  meta?: ReactNode
  /** One StatusChip: the thing's own state. */
  status?: ReactNode
  /** Chips, or StatusChips for an attribute's state; nothing clickable. */
  tags?: ReactNode
  /** The one primary Button, at the action row's inline end. */
  action?: ReactNode
  /** Secondary Buttons, before the primary. */
  secondaryActions?: ReactNode
  /** A StatusLine saying how the primary's work stands, beside it. */
  actionStatus?: ReactNode
  /** A Button that destroys or discards, at the row's inline start, apart
   *  from the rest. */
  destructiveAction?: ReactNode
  /** The body. */
  children?: ReactNode
  as?: 'article' | 'section' | 'div'
  className?: string
}

type Plain = {
  href?: undefined
  current?: never
  linkProps?: never
  collapsible?: false
  foldedSummary?: never
  defaultOpen?: never
  open?: never
  onOpenChange?: never
  name?: never
}

type Link = Omit<Plain, 'href' | 'current' | 'linkProps'> & {
  /** The title becomes the card's one link, stretched over it. */
  href: string
  /** Marks the card the page it links to, with `aria-current="page"`. */
  current?: boolean
  /** The rest of the link's attributes, such as a router's `useLinkProps`.
   *  A router's active state goes to `current`, which draws the bar, not
   *  through an `aria-current` here. */
  linkProps?: LinkProps
}

type Collapsible = Pick<Plain, 'href' | 'current' | 'linkProps'> & {
  /** Folds the body and actions into a native `<details>`. */
  collapsible: true
  /** Shown only while folded. */
  foldedSummary?: ReactNode
  defaultOpen?: boolean
  /** The state it renders with; copy `onOpenChange`'s value back to keep it in step. */
  open?: boolean
  /** Reports each toggle. The browser toggles a card inserted open, so it may
   *  report `true` once on mount with `defaultOpen` or `open`. */
  onOpenChange?: (open: boolean) => void
  /** Cards sharing a name open one at a time. */
  name?: string
}

type CardProps = CardSlots & (Plain | Link | Collapsible)

/** One thing: its title a heading at the level the page gives, its meta,
 *  status, tags, body and one action row, with one primary. Plain; a link,
 *  its title stretched over the card with the actions above it; or
 *  collapsible, a native `<details>` that opens with no JS and prints open. */
export function Card({
  title,
  level,
  meta,
  status,
  tags,
  action,
  secondaryActions,
  actionStatus,
  destructiveAction,
  children,
  as: Root = 'article',
  className,
  ...mode
}: CardProps) {
  const Heading = `h${level}` as const
  const slots = (heading: ReactNode) => (
    <>
      <Heading className="mc-card-title mc-type-subheading">{heading}</Heading>
      {meta ? <span className="mc-card-meta">{meta}</span> : null}
      {status ? <span className="mc-card-status">{status}</span> : null}
      {tags ? <span className="mc-card-tags">{tags}</span> : null}
    </>
  )
  const acts = action || secondaryActions || actionStatus || destructiveAction
  const content = (
    <>
      {children ? <div className="mc-card-body">{children}</div> : null}
      {acts ? (
        <div className="mc-card-actions">
          {destructiveAction ? (
            <span className="mc-card-destructive">{destructiveAction}</span>
          ) : null}
          {secondaryActions}
          {actionStatus}
          {action}
        </div>
      ) : null}
    </>
  )

  if (mode.collapsible) {
    const { foldedSummary, defaultOpen, open, onOpenChange, name } = mode
    return (
      <Root className={cn('mc-card', className)}>
        <details
          className="mc-card-box mc-card-fold"
          name={name}
          open={open ?? defaultOpen}
          onToggle={
            onOpenChange && ((event) => onOpenChange(event.currentTarget.open))
          }
        >
          {/* A summary holds phrasing content and headings, so each slot is a span. */}
          <summary className="mc-card-head">
            {slots(title)}
            {foldedSummary ? (
              <span className="mc-card-folded">{foldedSummary}</span>
            ) : null}
            <ChevronDownIcon className="mc-card-marker" />
          </summary>
          {children || acts ? (
            <div className="mc-card-content">{content}</div>
          ) : null}
        </details>
      </Root>
    )
  }

  const { href, current, linkProps } = mode
  return (
    <Root className={cn('mc-card', className)}>
      <div
        className={cn(
          'mc-card-box',
          href !== undefined && 'mc-card-linked',
          current && 'mc-card-current',
        )}
      >
        <div className="mc-card-head">
          {slots(
            href === undefined ? (
              title
            ) : (
              <a
                {...linkProps}
                href={href}
                className="mc-card-link"
                aria-current={current ? 'page' : linkProps?.['aria-current']}
              >
                {title}
                <ArrowRightIcon className="mc-card-arrow" />
              </a>
            ),
          )}
        </div>
        {content}
      </div>
    </Root>
  )
}
