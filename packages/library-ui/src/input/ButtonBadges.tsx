import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { cn } from '../ground/cn.js'
import type { LinkProps } from '../ground/link.js'
import { ChainIcon } from '../glyphs/icons/ChainIcon.js'
import { KeyIcon } from '../glyphs/icons/KeyIcon.js'
import { KeysIcon } from '../glyphs/icons/KeysIcon.js'
import { SealIcon } from '../glyphs/icons/SealIcon.js'

/** What a press makes: a signature of the member's own, a signature by an
 *  organization, the organization's seal, or a place in the hash chain. */
export type ButtonBadge =
  'user-signature' | 'org-signature' | 'org-seal' | 'hash-chain'

const NAMES: Record<ButtonBadge, string> = {
  'user-signature': 'User signature',
  'org-signature': 'Org signature',
  'org-seal': 'Org seal',
  'hash-chain': 'Hash chain',
}

/** The icon each badge draws. */
export const ICONS: Record<ButtonBadge, typeof KeyIcon> = {
  'user-signature': KeyIcon,
  'org-signature': KeysIcon,
  'org-seal': SealIcon,
  'hash-chain': ChainIcon,
}

const times = (n: number) => (n === 1 ? '' : n === 2 ? ' twice' : ` ${n} times`)

/** What the press makes, said once for a button's description. */
export function describeBadges(badges: readonly ButtonBadge[]) {
  const count = (kind: ButtonBadge) => badges.filter((b) => b === kind).length
  const user = count('user-signature')
  const org = count('org-signature')
  const seal = count('org-seal')
  const chain = count('hash-chain')
  return [
    user > 0 && `Signs${times(user)} with your passkey`,
    org > 0 && `An organization signs it${times(org)}`,
    seal > 0 && `An organization seals it${times(seal)}`,
    chain > 0 && `Recorded in the hash chain${times(chain)}`,
  ]
    .filter(Boolean)
    .join('. ')
}

/** Whether a press asks for the member's passkey, which lights the page's
 *  KeyControl. */
export const signs = (badges: readonly ButtonBadge[]) =>
  badges.includes('user-signature')

const GAP = 8
const EDGE = 12

/** Puts the panel where it fits the viewport, above the badges or else below
 *  the button, with each row's badge set to fly in from its place on the
 *  button. Fixed, so that no clipping ancestor cuts it. */
function place(root: HTMLElement, rows = true) {
  const panel = root.querySelector<HTMLElement>(':scope > .mc-badge-panel')
  const strip = root.querySelector<HTMLElement>(':scope > .mc-badge-strip')
  const button = root.querySelector<HTMLElement>(':scope > .mc-button')
  if (!panel || !strip || !button) return
  panel.removeAttribute('data-placed')
  const bar = strip.getBoundingClientRect()
  const face = button.getBoundingClientRect()
  const width = panel.offsetWidth
  const height = panel.offsetHeight
  const view = document.documentElement.clientWidth
  const rtl = getComputedStyle(root).direction === 'rtl'
  const wanted = rtl ? face.left : face.right - width
  const x = Math.max(EDGE, Math.min(wanted, view - EDGE - width))
  const above = bar.top - height - GAP >= 4
  const y = above ? bar.top - height - GAP : face.bottom + GAP
  panel.style.setProperty('--mc-badge-x', `${x}px`)
  panel.style.setProperty('--mc-badge-y', `${y}px`)
  panel.dataset.placed = above ? 'above' : 'below'
  // Under a transformed ancestor, fixed is relative to that ancestor: move by
  // what the panel missed.
  const at = panel.getBoundingClientRect()
  if (Math.abs(at.left - x) > 0.5 || Math.abs(at.top - y) > 0.5) {
    panel.style.setProperty('--mc-badge-x', `${2 * x - at.left}px`)
    panel.style.setProperty('--mc-badge-y', `${2 * y - at.top}px`)
  }
  panel.style.transformOrigin = `${bar.left + bar.width / 2 - x}px ${
    bar.top + bar.height / 2 - y
  }px`
  if (!rows) return
  const from = [...strip.children]
  panel.querySelectorAll<HTMLElement>('.mc-badge-row').forEach((row) => {
    const kind = row.dataset.badge
    const source = from.find((el) => (el as HTMLElement).dataset.badge === kind)
    const target = row.firstElementChild
    if (!source || !target) return
    const a = source.getBoundingClientRect()
    const b = target.getBoundingClientRect()
    row.style.setProperty('--mc-badge-dx', `${a.left - b.left}px`)
    row.style.setProperty('--mc-badge-dy', `${a.top - b.top}px`)
  })
}

type BadgedProps = {
  badges: readonly ButtonBadge[]
  compact: boolean
  href?: string
  linkLabel: string
  linkProps?: LinkProps
  className?: string
  children: ReactNode
}

/** The badges on a Button's top edge and the one panel that names them. They
 *  sit beside the `<button>`, never inside it, so that a tap on a badge does
 *  not press it and the panel's link is no control nested in a control. Hover
 *  on the badges or the panel, and keyboard focus on the button, open the
 *  panel with no script; the script adds the tap, Escape, its place on the
 *  screen, the link's place in the tab order, which it holds open while focus
 *  moves from the button to the link, and the press that closes it. A press
 *  closes the panel so that it never covers what the press shows, and it
 *  stays closed while the button is busy and through the focus the page, or a
 *  dialog the press opened, takes and returns, until focus lands on any other
 *  element, the window takes focus from the button, or the pointer comes back
 *  to the badges. A dialog the press opens is a modal of its own or a level of
 *  the one around the button, and either keeps the press. */
export function ButtonBadges({
  badges,
  compact,
  href,
  linkLabel,
  linkProps,
  className,
  children,
}: BadgedProps) {
  const root = useRef<HTMLSpanElement>(null)
  const touch = useRef(false)
  const pressed = useRef(false)
  const unwatch = useRef<() => void>(undefined)
  const [tapped, setTapped] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)

  const kinds = (Object.keys(NAMES) as ButtonBadge[])
    .map((kind) => ({ kind, n: badges.filter((b) => b === kind).length }))
    .filter(({ n }) => n > 0)

  const armed = hovered || tapped || focused
  useEffect(() => {
    if (!armed || !root.current) return
    const el = root.current
    const follow = () => place(el, false)
    const onDown = (event: globalThis.PointerEvent) => {
      const own = el.querySelectorAll(
        ':scope > .mc-badge-strip, :scope > .mc-badge-panel',
      )
      const target = event.target as Node
      if (![...own].some((part) => part.contains(target))) setTapped(false)
    }
    addEventListener('scroll', follow, true)
    addEventListener('resize', follow)
    document.addEventListener('pointerdown', onDown)
    return () => {
      removeEventListener('scroll', follow, true)
      removeEventListener('resize', follow)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [armed])

  // From mount, since CSS shows the panel before any state says it is open;
  // whether the panel shows is what arms it. On the window in the capture
  // phase, ahead of the overlay stack's own listener, so the first Escape
  // closes the panel and a second reaches the Dialog or Drawer around it.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return
      const panel = root.current?.querySelector('.mc-badge-panel')
      if (!panel || getComputedStyle(panel).visibility !== 'visible') return
      event.preventDefault()
      event.stopPropagation()
      setDismissed(true)
      setTapped(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  useEffect(() => () => unwatch.current?.(), [])

  /** The modal or level around a node that the button is not in, which a
   *  press or its caller opened over it. A level focuses its heading in the
   *  header, so that counts while the button's own body is hidden. */
  const otherLevel = (node: Node | null) => {
    if (!(node instanceof Element)) return null
    for (const level of [':modal', '.mc-dialog-body']) {
      const found = node.closest(level)
      if (found && !found.contains(root.current)) return found
    }
    const covered =
      root.current?.closest<HTMLElement>('.mc-dialog-body')?.hidden
    return covered ? node.closest('.mc-dialog-title') : null
  }

  const enter = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return
    pressed.current = false
    setHovered(true)
    setDismissed(false)
    if (root.current) place(root.current)
  }
  const leave = () => setHovered(false)
  return (
    <span
      ref={root}
      className={cn(
        'mc-button-badged',
        compact && 'mc-button-badged-compact',
        className,
      )}
      data-tapped={tapped || undefined}
      data-dismissed={dismissed || undefined}
      onClickCapture={(event) => {
        const own = root.current?.querySelector(':scope > .mc-button')
        if (!own?.contains(event.target as Node)) return
        pressed.current = own === document.activeElement
        setDismissed(true)
        setTapped(false)
      }}
      onFocus={(event) => {
        if (pressed.current) return
        if (!event.target.matches(':focus-visible') || !root.current) return
        root.current.dataset.focused = ''
        setDismissed(false)
        setFocused(true)
        place(root.current)
      }}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null
        if (root.current?.contains(next)) return
        // Focus the page takes from a busy button is still the press's, and so
        // is focus a dialog or one of its levels opened over it takes, until
        // focus lands elsewhere; focus that goes to another element, or
        // leaves the window, ends it.
        const busy = root.current?.querySelector(
          ':scope > .mc-button:is(:disabled, [aria-busy="true"])',
        )
        if ((next && !otherLevel(next)) || !busy || !document.hasFocus())
          pressed.current = false
        if (pressed.current && !unwatch.current) {
          const settle = (e: FocusEvent) => {
            const to = e.target as Node
            if (otherLevel(to)) return
            if (!root.current?.contains(to)) pressed.current = false
            unwatch.current?.()
          }
          document.addEventListener('focusin', settle)
          unwatch.current = () => {
            document.removeEventListener('focusin', settle)
            unwatch.current = undefined
          }
        }
        delete root.current?.dataset.focused
        setFocused(false)
      }}
    >
      {children}
      <span
        className="mc-badge-strip"
        aria-hidden="true"
        onPointerEnter={enter}
        onPointerLeave={leave}
        onPointerDown={(event) => {
          touch.current = event.pointerType !== 'mouse'
        }}
        onClick={() => {
          if (!touch.current || !root.current) return
          touch.current = false
          if (!tapped) {
            pressed.current = false
            setDismissed(false)
            place(root.current)
          }
          setTapped(!tapped)
        }}
      >
        {badges.map((kind, i) => {
          const Icon = ICONS[kind]
          return (
            <span key={i} className="mc-badge" data-badge={kind}>
              <Icon />
            </span>
          )
        })}
      </span>
      <span
        className="mc-badge-panel"
        onPointerEnter={enter}
        onPointerLeave={leave}
      >
        {kinds.map(({ kind, n }) => {
          const Icon = ICONS[kind]
          return (
            <span key={kind} className="mc-badge-row" data-badge={kind}>
              <span className="mc-badge">
                <Icon />
              </span>
              <span className="mc-badge-name">
                {NAMES[kind]}
                {n > 1 && <span className="mc-badge-count">{` (${n})`}</span>}
              </span>
            </span>
          )
        })}
        {href !== undefined && (
          <a {...linkProps} className="mc-badge-link" href={href}>
            {linkLabel}
          </a>
        )}
      </span>
    </span>
  )
}
