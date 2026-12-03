// The proposed PageHeader, EntityRef, Tooltip and SplitView, sketched.
// Proposal only: nothing here is exported from library-ui.
import {
  cloneElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'

// ---------------------------------------------------------------- Float

/** Places a floating box under (or above) a trigger's rect, inside the window. */
function floatStyle(rect: DOMRect, width: number, height: number) {
  const below = rect.bottom + height + 8 <= innerHeight
  return {
    left: Math.max(8, Math.min(rect.left, innerWidth - width - 8)),
    top: below ? rect.bottom + 6 : undefined,
    bottom: below ? undefined : innerHeight - rect.top + 6,
  }
}

// ---------------------------------------------------------------- PageHeader

export type Crumb = { label: string; href: string }

/**
 * The top of a page: where you are, what this is, its state, and what you
 * can do to it. One per page; it owns the page's h1.
 */
export function PageHeader({
  breadcrumb,
  back,
  title,
  description,
  status,
  actions,
  level = 1,
}: {
  /** Ancestors, outermost first. The page itself is added as the last. */
  breadcrumb?: Crumb[]
  /** Instead of a breadcrumb, when there is one obvious way back. */
  back?: Crumb
  title: string
  description?: ReactNode
  status?: ReactNode
  actions?: ReactNode
  /** 1 on a real page; the sketch nests it under its own h1. */
  level?: 1 | 2
}) {
  const H = `h${level}` as const
  return (
    <header className="pf-header">
      {breadcrumb ? (
        <nav aria-label="Breadcrumb" className="pf-crumbs">
          <ol>
            {breadcrumb.map((c) => (
              <li key={c.href}>
                <a href={c.href}>{c.label}</a>
              </li>
            ))}
            <li aria-current="page">{title}</li>
          </ol>
        </nav>
      ) : back ? (
        <a className="pf-back" href={back.href}>
          <span aria-hidden>← </span>
          {back.label}
        </a>
      ) : null}
      <div className="pf-header-row">
        <div className="pf-header-titles">
          <div className="pf-header-title">
            <H>{title}</H>
            {status}
          </div>
          {description && <p className="pf-header-desc">{description}</p>}
        </div>
        {actions && <div className="pf-header-actions">{actions}</div>}
      </div>
    </header>
  )
}

// ---------------------------------------------------------------- Tooltip

/**
 * A short label for a control that shows only an icon. The label is the
 * control's accessible name; the tooltip is its picture for sighted users.
 * It never holds anything to click or read at length: that is a Popover.
 */
export function Tooltip({
  label,
  children,
}: {
  label: string
  children: ReactElement<Record<string, unknown>>
}) {
  const [rect, setRect] = useState<DOMRect>()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const show = (el: Element, delay: number) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setRect(el.getBoundingClientRect()), delay)
  }
  const hide = () => {
    clearTimeout(timer.current)
    setRect(undefined)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (!rect) return
    const esc = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && hide()
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [rect])
  const trigger = cloneElement(children, {
    'aria-label': label,
    onPointerEnter: (e: PointerEvent) =>
      e.pointerType === 'mouse' && show(e.currentTarget, 400),
    onPointerLeave: hide,
    onFocus: (e: { currentTarget: Element }) => show(e.currentTarget, 0),
    onBlur: hide,
  })
  return (
    <>
      {trigger}
      {rect &&
        createPortal(
          // Hidden from assistive tech: the same words are the trigger's name.
          <div
            className="pf-tooltip"
            aria-hidden
            style={floatStyle(rect, label.length * 7 + 20, 32)}
          >
            {label}
          </div>,
          document.body,
        )}
    </>
  )
}

/** An icon-only button with its Tooltip. `label` is required, never optional. */
export function IconButton({
  icon,
  label,
  onClick,
  pressed,
  plainTitle,
}: {
  icon: ReactNode
  label: string
  onClick?: () => void
  pressed?: boolean
  /** Sketch only: the `title=` pattern, to compare against. */
  plainTitle?: boolean
}) {
  const button = (
    <button
      type="button"
      className="pf-icon"
      aria-pressed={pressed}
      onClick={onClick}
      title={plainTitle ? label : undefined}
    >
      <span aria-hidden className="pf-icon-art">
        {icon}
      </span>
    </button>
  )
  return plainTitle ? button : <Tooltip label={label}>{button}</Tooltip>
}

// ---------------------------------------------------------------- EntityRef

export type Entity =
  | {
      kind: 'paper'
      id: string
      name: string
      authors: string
      year: number
      pages: number
    }
  | {
      kind: 'task'
      id: string
      name: string
      status: ReactNode
      assignee: string
    }
  | {
      kind: 'person'
      id: string
      name: string
      role: string
      open: number
    }

const KIND: Record<Entity['kind'], { glyph: string; word: string }> = {
  paper: { glyph: '▤', word: 'Paper' },
  task: { glyph: '☐', word: 'Task' },
  person: { glyph: '◉', word: 'Person' },
}

/**
 * An inline link to a thing the app knows: a paper, a task, a person. Its
 * kind shows as a glyph and is said in words; hover or focus previews it.
 * The link still goes where it says.
 */
export function EntityRef({
  entity,
  href,
  plainTitle,
}: {
  entity: Entity
  href: string
  /** Sketch only: a plain link with `title=`, to compare against. */
  plainTitle?: boolean
}) {
  const [rect, setRect] = useState<DOMRect>()
  const id = useId()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const kind = KIND[entity.kind]
  const hide = useCallback(() => {
    clearTimeout(timer.current)
    setRect(undefined)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  if (plainTitle)
    return (
      <a href={href} title={entity.name}>
        {entity.name}
      </a>
    )
  const show = (el: Element, delay: number) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setRect(el.getBoundingClientRect()), delay)
  }
  return (
    <>
      <a
        href={href}
        className="pf-ref"
        data-kind={entity.kind}
        aria-describedby={rect ? id : undefined}
        onPointerEnter={(e) =>
          e.pointerType === 'mouse' && show(e.currentTarget, 300)
        }
        onPointerLeave={hide}
        onFocus={(e) => show(e.currentTarget, 0)}
        onBlur={hide}
        onKeyDown={(e) => e.key === 'Escape' && hide()}
      >
        <span className="pf-ref-glyph" aria-hidden>
          {kind.glyph}
        </span>
        <span className="pf-hidden">{kind.word}: </span>
        {entity.name}
      </a>
      {rect &&
        createPortal(
          <div
            id={id}
            role="tooltip"
            className="pf-preview"
            style={floatStyle(rect, 320, 140)}
          >
            <p className="pf-preview-kind">
              <span aria-hidden>{kind.glyph}</span> {kind.word}
            </p>
            <p className="pf-preview-name">{entity.name}</p>
            {entity.kind === 'paper' && (
              <p>
                {entity.authors}, {entity.year} · {entity.pages} pages
              </p>
            )}
            {entity.kind === 'task' && (
              <p className="pf-preview-row">
                {entity.status} Assigned to {entity.assignee}
              </p>
            )}
            {entity.kind === 'person' && (
              <p>
                {entity.role} · {entity.open} open tasks
              </p>
            )}
            <p className="pf-preview-hint">Click to open.</p>
          </div>,
          document.body,
        )}
    </>
  )
}

// ---------------------------------------------------------------- SplitView

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n))

function stored(key: string | undefined): number | undefined {
  if (!key) return undefined
  try {
    const v = Number(localStorage.getItem(key))
    return v > 0 && v < 1 ? v : undefined
  } catch {
    return undefined
  }
}

/**
 * Two panes side by side, the divider dragged or moved with arrow keys.
 * The share is remembered under `storageKey` and held between `min` and
 * `max`. Narrower than `stackBelow`, the panes stack and the divider goes.
 */
export function SplitView({
  label,
  start,
  end,
  defaultShare = 0.5,
  min = 0.3,
  max = 0.75,
  storageKey,
  resetNonce,
}: {
  /** Names the divider: "Resize the task and the paper". */
  label: string
  start: ReactNode
  end: ReactNode
  defaultShare?: number
  min?: number
  max?: number
  storageKey?: string
  /** Sketch only: bumping it resets the share. */
  resetNonce?: number
}) {
  const [share, setShare] = useState(() =>
    clamp(stored(storageKey) ?? defaultShare, min, max),
  )
  const [dragging, setDragging] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const lastReset = useRef(resetNonce)
  useEffect(() => {
    if (resetNonce === lastReset.current) return
    lastReset.current = resetNonce
    setShare(clamp(defaultShare, min, max))
  }, [resetNonce, defaultShare, min, max])
  useEffect(() => {
    if (!storageKey) return
    try {
      localStorage.setItem(storageKey, String(share))
    } catch {
      // Storage is a convenience; the split still works without it.
    }
  }, [share, storageKey])
  const set = (n: number) => setShare(clamp(n, min, max))
  const onKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.02
    const to =
      e.key === 'ArrowLeft'
        ? share - step
        : e.key === 'ArrowRight'
          ? share + step
          : e.key === 'Home'
            ? min
            : e.key === 'End'
              ? max
              : e.key === 'Enter'
                ? defaultShare
                : undefined
    if (to === undefined) return
    e.preventDefault()
    set(to)
  }
  const onMove = (e: PointerEvent) => {
    if (!dragging || !box.current) return
    const r = box.current.getBoundingClientRect()
    set((e.clientX - r.left) / r.width)
  }
  const pct = Math.round(share * 100)
  return (
    <div
      ref={box}
      className="pf-split"
      data-dragging={dragging || undefined}
      style={{ '--pf-share': `${pct}%` } as CSSProperties}
    >
      <div className="pf-pane">{start}</div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={label}
        aria-valuenow={pct}
        aria-valuemin={Math.round(min * 100)}
        aria-valuemax={Math.round(max * 100)}
        aria-valuetext={`${pct}% to the first pane`}
        tabIndex={0}
        className="pf-divider"
        onKeyDown={onKey}
        onDoubleClick={() => set(defaultShare)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          setDragging(true)
        }}
        onPointerMove={onMove}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
      >
        <span className="pf-grip" aria-hidden />
      </div>
      <div className="pf-pane">{end}</div>
    </div>
  )
}
