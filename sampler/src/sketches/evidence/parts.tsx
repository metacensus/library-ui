// The proposed Evidence family's parts, sketched: MatchBadge, Excerpt,
// SourceRef with its preview, and the paper. Proposal only.
import { Chip } from '@metacensus/library-ui'
import {
  PdfPage,
  PdfReader,
  configurePdf,
  type PdfMark,
  type PdfTarget,
} from '@metacensus/library-ui/pdf'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  placesOf,
  summary,
  type Evidence,
  type Place,
  type Source,
  type Subject,
} from './model'

configurePdf({ assets: '/pdf-assets/' })

export const sourceOf = (source: Source) => ({
  url: source.file,
  sha256: source.sha256,
})

/** One tone map for how a place lands, always in words. */
export function MatchBadge({ place }: { place: Place }) {
  switch (place.resolution) {
    case 'exact':
      return (
        <Chip family="purple">{place.quote ? 'Exact quote' : 'Region'}</Chip>
      )
    case 'approximate':
      return <Chip family="blue">Approximate</Chip>
    case 'page':
      return <Chip family="grey">Page {place.page} only</Chip>
    case 'missing':
      return <Chip family="red">Not found</Chip>
  }
}

/** The quoted words, where they are, and how well they land. */
export function Excerpt({
  place,
  source,
  compact,
}: {
  place: Place
  source: Source
  compact?: boolean
}) {
  const body =
    place.resolution === 'missing' ? (
      <p className="ev-excerpt-none">Nothing in this paper matches.</p>
    ) : place.resolution === 'page' ? (
      <p className="ev-excerpt-none">
        The extractor found page {place.page}, but no exact words.
      </p>
    ) : place.quote ? (
      <blockquote>“{place.quote}”</blockquote>
    ) : (
      <p className="ev-excerpt-region">{place.describes}</p>
    )
  return (
    <figure className="ev-excerpt">
      {body}
      <figcaption>
        <MatchBadge place={place} />
        <span>
          {compact ? '' : `${source.authors} ${source.year}, `}
          {place.page ? `p. ${place.page}` : 'no page'}
        </span>
      </figcaption>
    </figure>
  )
}

const GLYPH = { one: '', several: '', page: '~', none: '?' } as const

/**
 * The inline trigger: the words that carry a link. Hover or focus previews
 * the excerpts; activating opens them. Its state is in words, in the preview
 * and its accessible name, never in colour alone.
 */
export function SourceRef({
  subject,
  evidence,
  onOpen,
  children,
  active,
}: {
  subject: Subject
  evidence: Evidence
  onOpen: (subject: Subject) => void
  children: ReactNode
  active?: boolean
}) {
  const places = placesOf(evidence, subject)
  const { state, words } = summary(places)
  const [rect, setRect] = useState<DOMRect>()
  const ref = useRef<HTMLButtonElement>(null)
  const id = useId()
  const show = () => setRect(ref.current?.getBoundingClientRect())
  const hide = () => setRect(undefined)
  return (
    <>
      <button
        ref={ref}
        type="button"
        className={`ev-ref ev-ref-${state}`}
        aria-current={active || undefined}
        aria-describedby={rect ? id : undefined}
        aria-label={`${typeof children === 'string' ? children : subject.text}: ${words}`}
        onPointerEnter={(e) => e.pointerType === 'mouse' && show()}
        onPointerLeave={hide}
        onFocus={show}
        onBlur={hide}
        onKeyDown={(e) => e.key === 'Escape' && hide()}
        onClick={() => {
          hide()
          onOpen(subject)
        }}
      >
        {children}
        {GLYPH[state] && <sup aria-hidden>{GLYPH[state]}</sup>}
      </button>
      {rect &&
        createPortal(
          <div
            id={id}
            role="tooltip"
            className="ev-preview"
            style={{
              left: Math.min(rect.left, innerWidth - 360),
              top:
                rect.bottom + 260 > innerHeight ? undefined : rect.bottom + 6,
              bottom:
                rect.bottom + 260 > innerHeight
                  ? innerHeight - rect.top + 6
                  : undefined,
            }}
          >
            <p className="ev-preview-head">
              {subject.kind === 'value' ? subject.text : 'Evidence'}:{' '}
              <strong>{words}</strong>
            </p>
            {places.slice(0, 2).map((p) => (
              <Excerpt key={p.id} place={p} source={evidence.source} compact />
            ))}
            {places.length > 2 && (
              <p className="note">and {places.length - 2} more</p>
            )}
            <p className="note">Click to open in the paper.</p>
          </div>,
          document.body,
        )}
    </>
  )
}

/** The document side: the whole paper, scrolled to a place. */
export function Paper({
  evidence,
  marks,
  current,
  target,
  jump,
  onMarkActivate,
}: {
  evidence: Evidence
  marks: PdfMark[]
  current?: string
  target?: PdfTarget
  jump: number
  onMarkActivate?: (id: string) => void
}) {
  return (
    <PdfReader
      className="ev-reader"
      source={sourceOf(evidence.source)}
      marks={marks}
      current={current}
      target={target}
      jump={jump}
      onMarkActivate={onMarkActivate}
    />
  )
}

/** A place drawn as a crop of its page, or its whole page when only that is known. */
export function PlaceCrop({
  place,
  evidence,
}: {
  place: Place
  evidence: Evidence
}) {
  if (place.resolution === 'missing' || !place.page) return null
  return (
    <PdfPage
      className={place.anchor ? 'ev-crop' : 'ev-crop ev-crop-page'}
      source={sourceOf(evidence.source)}
      page={place.page}
      crop={place.anchor}
      label={place.quote ?? place.describes ?? `Page ${place.page}`}
      marks={
        place.anchor
          ? [
              {
                id: place.id,
                label: place.quote ?? place.id,
                anchor: place.anchor,
                look: 'fill',
              },
            ]
          : []
      }
    />
  )
}

/** Steps through a subject's places, one shown at a time. */
export function useStepper(count: number, key: unknown) {
  const [index, setIndex] = useState(0)
  useEffect(() => setIndex(0), [key])
  return [Math.min(index, Math.max(count - 1, 0)), setIndex] as const
}
