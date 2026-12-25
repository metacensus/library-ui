import { useRef, useState, type ReactNode } from 'react'
import { Popover } from 'react-aria-components/Popover'
import { cn } from '../../ground/cn.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import { useLayer } from '../../ground/app/layer.js'
import { useOverlay } from '../../ground/app/overlay.js'
import { panel } from '../../input/app/panel.js'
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
  /** The bio, clamped to the card and shown whole in a panel below it while
   *  the card is hovered or focused. */
  children?: ReactNode
}

/** Whether the card holds more than it shows: a bio clamped to its lines, or
 *  a card too short for its bio. */
/** Whether the card or the clamp cuts content off. Only an element that clips
 *  counts, and by more than a px: a heading's glyphs reaching past a tight line
 *  box, as some fonts' do, spill without hiding anything. */
const clipped = (card: HTMLElement | null) =>
  card !== null &&
  [card, ...card.querySelectorAll<HTMLElement>('*')].some(
    (el) =>
      getComputedStyle(el).overflowY !== 'visible' &&
      el.scrollHeight > el.clientHeight + 1,
  )

const bioLinks = (root: ParentNode) =>
  Array.from(root.querySelectorAll<HTMLElement>('.mc-contributor-bio a'))

/** The panel repeats the bio the card holds: hide the copy from assistive tech
 *  and the tab order, and mark the link matching the card's focused one, which
 *  the clamp may hide. */
const settle = (copy: HTMLDivElement | null, focus: number | null) => {
  copy
    ?.querySelectorAll<HTMLElement>('a, button, [tabindex]')
    .forEach((el) => (el.tabIndex = -1))
  copy?.querySelectorAll('a').forEach((a, i) => {
    if (i === focus) a.setAttribute('data-focus', '')
    else a.removeAttribute('data-focus')
  })
}

/** A person who contributes: photo or initials, name, role, flavor and bio,
 *  in a fixed 18rem by 12rem footprint. Hovered or focused, a bio the card
 *  clips opens whole in a Popover panel below the card until both end or Escape is
 *  pressed, so it needs a `client:` directive to open. */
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
  usePressableStyle()
  const Name = `h${level}` as const
  const shellRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const { locate, raise, portal, layer } = useLayer()
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  // The card bio's link holding focus, by position, for the panel's copy.
  const [focusLink, setFocusLink] = useState<number | null>(null)
  // Measured as hover or focus begins: a bio that fits opens no panel.
  const [clamped, setClamped] = useState(false)
  // Escape holds the panel down until a new focus, or until hover and focus
  // have both ended: removing the panel can fire a fresh mouseenter.
  const [dismissed, setDismissed] = useState(false)
  if (dismissed && !hovered && !focused) setDismissed(false)
  const open = clamped && (hovered || focused) && !dismissed

  useOverlay('popover', open, { close: () => setDismissed(true) })

  return (
    <div
      ref={(shell) => {
        shellRef.current = shell
        locate(shell)
      }}
      className="mc-contributor-shell"
      onMouseEnter={() => {
        setClamped(clipped(cardRef.current))
        setHovered(true)
      }}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={(event) => {
        const card = cardRef.current
        if (card) {
          const target = event.target as HTMLElement
          const at = bioLinks(card).indexOf(target)
          // The copy rings the link as the card's own ring rule would.
          setFocusLink(at < 0 || !target.matches(':focus-visible') ? null : at)
          // Focusing a clipped link scrolls the clamp or the card.
          card.scrollTop = 0
          card
            .querySelectorAll<HTMLElement>('.mc-contributor-bio > *')
            .forEach((el) => (el.scrollTop = 0))
        }
        setClamped(clipped(cardRef.current))
        setFocused(true)
        setDismissed(false)
      }}
      onBlurCapture={(event) => {
        setFocusLink(null)
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setFocused(false)
      }}
    >
      <div
        ref={cardRef}
        className={cn(
          'mc-contributor',
          children != null && 'mc-contributor-with-bio',
        )}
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
        {children != null && (
          <div className="mc-contributor-bio">{children}</div>
        )}
      </div>
      {layer}
      {children != null && (
        <Popover
          ref={raise}
          {...panel({ className: 'mc-contributor-panel', surface: true })}
          triggerRef={shellRef}
          isOpen={open}
          onOpenChange={(next) => next || setDismissed(true)}
          isNonModal
          offset={0}
          UNSTABLE_portalContainer={portal}
        >
          <div
            ref={(copy) => settle(copy, focusLink)}
            aria-hidden
            className="mc-contributor-bio"
          >
            {children}
          </div>
        </Popover>
      )}
    </div>
  )
}
