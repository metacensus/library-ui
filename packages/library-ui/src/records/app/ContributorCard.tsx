import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { useUNSAFE_PortalContext } from 'react-aria/PortalProvider'
import { cn } from '../../ground/cn.js'
import { PersonMark } from '../PersonMark.js'
import {
  FlavorChip,
  type ContributorFlavor,
} from '../../glyphs/ContributorFlavor.js'

type ContributorCardProps = {
  name: string
  href?: string
  image?: string
  role?: string
  /** `role` is a MetaCensus title, set in the accent. */
  metacensusTitle?: boolean
  flavor?: ContributorFlavor
  /** The heading level of the name. */
  level: 1 | 2 | 3 | 4 | 5 | 6
  /** The bio, clamped to the card and shown whole while it is hovered or
   *  focused. */
  children?: ReactNode
}

type Rect = { top: number; left: number; width: number }

/** The floated copy repeats the resting card, which keeps focus and the
 *  accessible content: hide the copy from assistive tech and the tab order,
 *  and keep its bottom on screen. */
const settle = (copy: HTMLDivElement | null) => {
  if (!copy) return
  copy
    .querySelectorAll<HTMLElement>('a, button, [tabindex]')
    .forEach((el) => (el.tabIndex = -1))
  const over = copy.getBoundingClientRect().bottom - window.innerHeight
  if (over > 0)
    copy.style.top = `${Math.max(0, parseFloat(copy.style.top) - over)}px`
}

/** A person who contributes: photo or initials, name, role, flavor and bio,
 *  in a fixed 18rem by 12rem footprint. Hovered or focused, the card grows
 *  from its footprint to float, lifted, over the page at full height until
 *  both end or Escape is pressed, so it needs a `client:` directive to grow. */
export function ContributorCard({
  name,
  href,
  image,
  role,
  metacensusTitle,
  flavor,
  level,
  children,
}: ContributorCardProps) {
  const Name = `h${level}` as const
  const shellRef = useRef<HTMLDivElement>(null)
  const { getContainer } = useUNSAFE_PortalContext()
  const [rect, setRect] = useState<Rect | null>(null)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  // Escape holds the card down until a new focus, or until hover and focus
  // have both ended: removing the copy can fire a fresh mouseenter.
  const [dismissed, setDismissed] = useState(false)
  if (dismissed && !hovered && !focused) setDismissed(false)
  const floating = rect !== null && (hovered || focused) && !dismissed
  // The copy grows in, lifted, and leaves through `out` before it unmounts.
  const [copy, setCopy] = useState<'in' | 'out' | null>(null)
  if (floating && copy !== 'in') setCopy('in')
  if (!floating && copy === 'in') setCopy('out')
  const [lifted, setLifted] = useState(false)
  useEffect(() => {
    if (copy !== 'in') return setLifted(false)
    const frame = requestAnimationFrame(() => setLifted(true))
    return () => cancelAnimationFrame(frame)
  }, [copy])

  const measure = () => {
    const r = shellRef.current?.getBoundingClientRect()
    if (r) setRect({ top: r.top, left: r.left, width: r.width })
  }

  // Keep the floating card on its shell while the page scrolls.
  useEffect(() => {
    if (!floating) return
    window.addEventListener('scroll', measure, true)
    window.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('scroll', measure, true)
      window.removeEventListener('resize', measure)
    }
  }, [floating])

  // From mount, so an Escape that follows the hover at once is not lost.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDismissed(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const card = (style?: CSSProperties) => (
    <div
      ref={
        style &&
        ((el) => {
          settle(el)
          // A copy that runs no exit goes at once.
          if (el && copy === 'out' && el.getAnimations().length === 0)
            setCopy(null)
        })
      }
      aria-hidden={style && true}
      className={cn(
        'mc-contributor',
        style ? 'mc-contributor-floating mc-lift' : 'mc-contributor-resting',
        children != null && 'mc-contributor-with-bio',
      )}
      data-lifted={style && lifted ? '' : undefined}
      data-exiting={style && copy === 'out' ? '' : undefined}
      onAnimationEnd={
        style &&
        ((event) => {
          if (event.target === event.currentTarget && copy === 'out')
            setCopy(null)
        })
      }
      style={style}
    >
      {flavor && (
        <span className="mc-contributor-flavor">
          <FlavorChip flavor={flavor} />
        </span>
      )}
      <div className="mc-contributor-head">
        <PersonMark name={name} image={image} size="large" aria-hidden />
        <div
          className={cn(
            'mc-contributor-names',
            flavor && `mc-contributor-names-${flavor === 'both' ? 2 : 1}`,
          )}
        >
          <Name className="mc-contributor-name">
            {href ? <a href={href}>{name}</a> : name}
          </Name>
          {role && (
            <p
              className={cn(
                'mc-contributor-role',
                metacensusTitle && 'mc-contributor-title',
              )}
            >
              {role}
            </p>
          )}
        </div>
      </div>
      {children != null && <div className="mc-contributor-bio">{children}</div>}
    </div>
  )

  return (
    <div
      ref={shellRef}
      className="mc-contributor-shell"
      onMouseEnter={() => {
        measure()
        setHovered(true)
      }}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => {
        measure()
        setFocused(true)
        setDismissed(false)
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setFocused(false)
      }}
    >
      {card()}
      {/* A transformed ancestor, such as a marquee, would hold a fixed card
          inside it; the portal sets it against the viewport, in the layer of
          a Dialog round it. */}
      {copy &&
        rect &&
        createPortal(
          card({ ...rect, zIndex: 50 }),
          getContainer?.() ?? document.body,
        )}
    </div>
  )
}
