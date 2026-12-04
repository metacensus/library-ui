import type { HTMLAttributes } from 'react'
import { StatusChip, type Tone } from '../feedback/StatusChip.js'
import type { Resolution } from './model.js'

type MatchBadgeProps = Omit<
  HTMLAttributes<HTMLSpanElement>,
  'children' | 'aria-label' | 'aria-labelledby'
> & {
  resolution: Resolution
  /** The page a page-only place is on. */
  page?: number
  exactLabel?: string
  approximateLabel?: string
  /** `{page}` stands for `page`; without one, it and the space before it go. */
  pageLabel?: string
  missingLabel?: string
}

const TONE = {
  exact: 'positive',
  approximate: 'caution',
  page: 'caution',
  missing: 'problem',
} as const satisfies Record<Resolution, Tone>

/** How a place lands on the paper in hand, as a StatusChip whose words and
 *  tone mean the same in every app. Whether a place is a quote or a region
 *  is the Excerpt's to show. */
export function MatchBadge({
  resolution,
  page,
  exactLabel = 'Exact',
  approximateLabel = 'Approximate',
  pageLabel = 'Page {page} only',
  missingLabel = 'Not found',
  ...props
}: MatchBadgeProps) {
  const words = {
    exact: exactLabel,
    approximate: approximateLabel,
    page: pageLabel
      .replace(page === undefined ? / ?\{page\}/ : '{page}', String(page ?? ''))
      .trim(),
    missing: missingLabel,
  }[resolution]
  return (
    <StatusChip tone={TONE[resolution]} {...props}>
      {words}
    </StatusChip>
  )
}
