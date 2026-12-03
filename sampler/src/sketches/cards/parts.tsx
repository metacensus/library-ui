// The proposed Card (plain, link and collapsible) and StatusChip, sketched.
// Chip and DescriptionList are the library's. Proposal only.
import { useId, useState, type ReactNode } from 'react'

// ---------------------------------------------------------------- StatusChip

export type StatusTone =
  'positive' | 'caution' | 'problem' | 'neutral' | 'progress'

const GLYPH: Record<StatusTone, string> = {
  positive: '✓',
  caution: '!',
  problem: '✕',
  neutral: '–',
  progress: '◐',
}

/**
 * A state, in words, with a tone that means the same thing everywhere.
 * The words are required: the tone only repeats them. Chip stays a plain tag.
 */
export function StatusChip({
  tone,
  children,
  colourOnly,
}: {
  tone: StatusTone
  children: string
  /** Sketch only: the pattern to compare against, colour with no words. */
  colourOnly?: boolean
}) {
  if (colourOnly)
    return (
      <span
        className="cd-status cd-status-dot"
        data-tone={tone}
        title={children}
      />
    )
  return (
    <span className="cd-status" data-tone={tone}>
      <span aria-hidden className="cd-status-glyph">
        {GLYPH[tone]}
      </span>
      {children}
    </span>
  )
}

// ---------------------------------------------------------------- Card

type CardProps = {
  title: ReactNode
  /** The heading level the page needs; a card never picks its own. */
  level?: 2 | 3 | 4
  /** The whole card goes here. One link, stretched over the card; the
   *  card's buttons still work above it. */
  href?: string
  /** A small line under the title: who, when, where. */
  meta?: ReactNode
  /** A StatusChip, top end. */
  status?: ReactNode
  /** Plain Chips: tags, not states. */
  tags?: ReactNode
  /** Buttons at the foot. */
  actions?: ReactNode
  /** Folds the body away; `summary` stays visible while folded. */
  collapsible?: boolean
  defaultOpen?: boolean
  summary?: ReactNode
  current?: boolean
  children?: ReactNode
}

export function Card({
  title,
  level = 3,
  href,
  meta,
  status,
  tags,
  actions,
  collapsible,
  defaultOpen = false,
  summary,
  current,
  children,
}: CardProps) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  const H = `h${level}` as const
  const shown = !collapsible || open
  const heading = href ? (
    <a href={href} className="cd-link" aria-current={current || undefined}>
      {title}
    </a>
  ) : collapsible ? (
    <button
      type="button"
      className="cd-toggle"
      aria-expanded={open}
      aria-controls={id}
      onClick={() => setOpen(!open)}
    >
      {title}
    </button>
  ) : (
    title
  )
  return (
    <article
      className="cd-card"
      data-link={href ? '' : undefined}
      data-current={current || undefined}
    >
      <header className="cd-head">
        <div className="cd-titles">
          <H className="cd-title">{heading}</H>
          {meta && <p className="cd-meta">{meta}</p>}
        </div>
        {status && <div className="cd-status-slot">{status}</div>}
      </header>
      {tags && <div className="cd-tags">{tags}</div>}
      {collapsible && !open && summary && (
        <p className="cd-summary">{summary}</p>
      )}
      {children && (
        <div id={id} className="cd-body" hidden={!shown}>
          {children}
        </div>
      )}
      {actions && shown && <footer className="cd-foot">{actions}</footer>}
    </article>
  )
}
