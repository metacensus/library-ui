import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../foundations/cn.js'
import { MatchBadge } from './MatchBadge.js'
import {
  pageOf,
  quoteOf,
  resolutionOf,
  type Place,
  type Resolution,
  type Source,
} from './model.js'

type ExcerptProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  place: Place
  /** Given, the caption names it by its cite. */
  source?: Source
  /** Default `resolutionOf(place)`. */
  resolution?: Resolution
  /** Below the caption: an Attribution of who found it, say. */
  children?: ReactNode
  /** `{page}` stands for the page. */
  pageOnlyLabel?: string
  missingLabel?: string
  /** `{page}` stands for the page. */
  pageLabel?: string
  noPageLabel?: string
}

/** One place in a paper: its quote with the words around it, or what it
 *  shows, or in words that only a page or nothing was found, and under it how
 *  it landed, whose paper, and what page. The paper itself is PdfReader. */
export function Excerpt({
  place,
  source,
  resolution = resolutionOf(place),
  children,
  pageOnlyLabel = 'Only page {page} was found, not the words',
  missingLabel = 'Nothing in this paper matches',
  pageLabel = 'p. {page}',
  noPageLabel = 'no page',
  className,
  ...props
}: ExcerptProps) {
  const page = pageOf(place)
  const at = (label: string) =>
    label.replace(
      page === undefined ? / ?\{page\}/ : '{page}',
      String(page ?? ''),
    )
  const quote = quoteOf(place)
  return (
    <figure className={cn('mc-excerpt', className)} {...props}>
      {quote ? (
        <blockquote className="mc-excerpt-words">
          {quote.prefix && (
            <span className="mc-excerpt-context">{quote.prefix}</span>
          )}
          <q className="mc-excerpt-quote">{quote.exact}</q>
          {quote.suffix && (
            <span className="mc-excerpt-context">{quote.suffix}</span>
          )}
        </blockquote>
      ) : place.describes ? (
        <p className="mc-excerpt-words">{place.describes}</p>
      ) : (
        resolution !== 'exact' &&
        resolution !== 'approximate' && (
          <p className="mc-excerpt-words mc-excerpt-said">
            {resolution === 'page' ? at(pageOnlyLabel) : missingLabel}
          </p>
        )
      )}
      <figcaption className="mc-excerpt-caption">
        <MatchBadge resolution={resolution} page={page} />
        {source && <span>{source.cite}</span>}
        <span>{page === undefined ? noPageLabel : at(pageLabel)}</span>
      </figcaption>
      {children}
    </figure>
  )
}
