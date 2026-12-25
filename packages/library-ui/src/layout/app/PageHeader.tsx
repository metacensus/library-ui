import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { cn } from '../../ground/cn.js'
import type { LinkProps } from '../../ground/link.js'
import { ChevronRightIcon } from '../../glyphs/icons/ChevronRightIcon.js'
import { StickyBar } from './StickyBar.js'

export type PageHeaderProps = {
  title: ReactNode
  /** 1 by default; 2 only where the page's h1 is elsewhere. */
  level?: 1 | 2
  /** The page's ancestors, outermost first. The page itself is the heading. */
  breadcrumb?: { href: string; label: string; linkProps?: LinkProps }[]
  breadcrumbLabel?: string
  status?: ReactNode
  description?: ReactNode
  /** The page's one primary action, a primary `Button` or a `CreateButton`,
   *  at the action row's inline end. */
  action?: ReactNode
  /** The page's other actions, secondary or text Buttons and Menus, before it. */
  secondaryActions?: ReactNode
  /** A `StatusLine` beside the primary, such as "Saved 2 minutes ago". */
  actionStatus?: ReactNode
  /** A `danger` Button, at the row's inline start, apart from the rest. */
  destructiveAction?: ReactNode
  /** Once the heading scrolls under the top edge, a compact copy of the
   *  title, the status and `action` sticks to the top. */
  sticky?: boolean
  className?: string
}

/** The crumbs collapse under this width of the header, in pixels at 16px. */
const NARROW = 36 * 16

/** Whether `el` is narrower than 36rem; false on the server. */
function useNarrow(el: { current: HTMLElement | null }) {
  const [narrow, setNarrow] = useState(false)
  useLayoutEffect(() => {
    const box = el.current!
    const rem = () => parseFloat(getComputedStyle(box).fontSize) / 16 || 1
    const measure = () => setNarrow(box.clientWidth < NARROW * rem())
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [el])
  return narrow
}

/** The heading's copy shows once the heading has scrolled above the top
 *  edge; it leaves over the exit duration, then unmounts. */
function useCondensed(
  on: boolean,
  heading: { current: HTMLElement | null },
): 'in' | 'out' | null {
  const [state, setState] = useState<'in' | 'out' | null>(null)
  useEffect(() => {
    if (!on) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry) return
      const above = !entry.isIntersecting && entry.boundingClientRect.top < 0
      setState((was) => (above ? 'in' : was ? 'out' : null))
    })
    observer.observe(heading.current!)
    return () => observer.disconnect()
  }, [on, heading])
  return state
}

/** The top of a task page: where it sits, its one heading, its status, what
 *  to do here and its action row, one primary at the end on the title's
 *  baseline. It renders inside `main`, so its `header` is not the page's
 *  banner, and it sets no outer margin or width. Under 36rem of its own
 *  width a breadcrumb of more than two ancestors shows the first and the
 *  last around a button that shows the rest; with `sticky`, a compact copy
 *  of its title, status and action sticks to the top once the heading has
 *  scrolled away. The copy is hidden from assistive technology and the tab
 *  order, so one header is heard. */
export function PageHeader({
  title,
  level = 1,
  breadcrumb,
  breadcrumbLabel = 'Breadcrumb',
  status,
  description,
  action,
  secondaryActions,
  actionStatus,
  destructiveAction,
  sticky,
  className,
}: PageHeaderProps) {
  const Heading = `h${level}` as const
  const self = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const narrow = useNarrow(self)
  const [expanded, setExpanded] = useState(false)
  const condensed = useCondensed(Boolean(sticky), heading)
  const acts = action || secondaryActions || actionStatus || destructiveAction

  const crumbs = breadcrumb ?? []
  const folded = narrow && !expanded && crumbs.length > 2
  const hidden = crumbs.length - 2

  return (
    <header ref={self} className={cn('mc-page-header', className)}>
      {crumbs.length ? (
        <nav aria-label={breadcrumbLabel} className="mc-page-header-crumbs">
          <ol
            role="list"
            className="mc-page-header-crumbs-list mc-type-caption"
          >
            {crumbs.map(({ href, label, linkProps }, i) =>
              folded && i > 0 && i < crumbs.length - 1 ? (
                i === 1 && (
                  <li key="more">
                    <button
                      type="button"
                      className="mc-page-header-crumbs-more"
                      aria-label={`Show ${hidden} more`}
                      onClick={() => {
                        setExpanded(true)
                        // The first revealed crumb takes focus from the button.
                        requestAnimationFrame(() =>
                          self.current
                            ?.querySelectorAll<HTMLElement>(
                              '.mc-page-header-crumbs-list a',
                            )[1]
                            ?.focus(),
                        )
                      }}
                    >
                      …
                    </button>
                    <ChevronRightIcon className="mc-page-header-crumbs-sep" />
                  </li>
                )
              ) : (
                <li key={i}>
                  <a {...linkProps} href={href}>
                    {label}
                  </a>
                  {i < crumbs.length - 1 && (
                    <ChevronRightIcon className="mc-page-header-crumbs-sep" />
                  )}
                </li>
              ),
            )}
          </ol>
        </nav>
      ) : null}
      <div className="mc-page-header-row">
        <div className="mc-page-header-title">
          <Heading ref={heading} className="mc-type-display">
            {title}
          </Heading>
          {status}
        </div>
        {acts ? (
          <div className="mc-page-header-actions">
            {destructiveAction ? (
              <span className="mc-page-header-destructive">
                {destructiveAction}
              </span>
            ) : null}
            {secondaryActions}
            {actionStatus}
            {action}
          </div>
        ) : null}
      </div>
      {description ? (
        <p className="mc-page-header-description">{description}</p>
      ) : null}
      {condensed && (
        <Condensed
          header={self}
          leaving={condensed === 'out'}
          title={title}
          status={status}
          action={action}
        />
      )}
    </header>
  )
}

/** The compact copy, fixed to the top across the header's column: it rises
 *  in, and leaves over the exit duration before it unmounts. */
function Condensed({
  header,
  leaving,
  title,
  status,
  action,
}: {
  header: { current: HTMLElement | null }
  leaving: boolean
  title: ReactNode
  status: ReactNode
  action: ReactNode
}) {
  const copy = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<CSSProperties>()
  useLayoutEffect(() => {
    const el = header.current!
    const place = () => {
      const column = el.closest('main') ?? el
      const outer = column.getBoundingClientRect()
      const inner = el.getBoundingClientRect()
      setBox({
        left: outer.left,
        width: outer.width,
        paddingInline: `${inner.left - outer.left}px ${outer.right - inner.right}px`,
      })
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(el)
    return () => observer.disconnect()
  }, [header])
  useEffect(() => {
    copy.current
      ?.querySelectorAll<HTMLElement>('a, button, input, select, [tabindex]')
      .forEach((el) => (el.tabIndex = -1))
  })
  const [gone, setGone] = useState(false)
  useEffect(() => {
    if (!leaving) return setGone(false)
    // An exit that runs nothing, after a key press, goes at once.
    if (!copy.current?.getAnimations().length) setGone(true)
  }, [leaving])
  if (gone) return null
  return (
    <div
      ref={copy}
      aria-hidden="true"
      className="mc-page-header-condensed mc-rise"
      data-exiting={leaving || undefined}
      style={box}
      onAnimationEnd={(e) => {
        if (leaving && e.target === e.currentTarget) setGone(true)
      }}
    >
      <StickyBar side="top">
        <span className="mc-page-header-condensed-title mc-type-heading">
          {title}
        </span>
        {status}
        {action ? (
          <span className="mc-page-header-condensed-action">{action}</span>
        ) : null}
      </StickyBar>
    </div>
  )
}
