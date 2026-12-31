import {
  useContext,
  useId,
  type CSSProperties,
  type ComponentProps,
  type ReactNode,
  type Ref,
} from 'react'
import { Popover } from 'react-aria-components/Popover'
import { Pressable } from 'react-aria-components/Pressable'
import { PreviewTrigger } from 'react-aria-components/PreviewTrigger'
import { panel } from '../../input/app/panel.js'
import { useOverlayState } from '../../ground/app/overlay.js'
import type { LinkProps } from '../../ground/link.js'
import { Excerpt, type ExcerptWords } from '../Excerpt.js'
import {
  pageOf,
  resolutionOf,
  type Evidence,
  type Resolution,
} from '../model.js'
import { LayoutContext } from './context.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import { formatCount } from '../../ground/count.js'

/** A SourceRef's words, its Excerpts' too: one table an app translates and
 *  spreads onto every SourceRef and the elements that hold them. */
export type SourceRefWords = ExcerptWords & {
  summaryOneLabel?: string
  /** `{count}` stands for the places found. */
  summaryManyLabel?: string
  /** `{page}` stands for the pages, joined by commas. */
  summaryPageLabel?: string
  summaryMissingLabel?: string
  /** `{count}` stands for the places not shown. */
  moreLabel?: string
}

type SourceRefProps = SourceRefWords & {
  evidence: Evidence
  /** The id of the Subject whose places it says. */
  subject: string
  children: ReactNode
  onOpen?: (subject: string) => void
  /** A link in place of a button. */
  href?: string
  /** Read only with `href`. */
  linkProps?: LinkProps
} & (
    | { look?: 'words'; label?: never }
    // A bare number names nothing, so a note says what it is: 'Note 1'.
    | { look: 'note'; label: string }
  )

const ORDER: Resolution[] = ['exact', 'approximate', 'page', 'missing']

const PREVIEWED = 2

/** The ref's own props arrive from PreviewTrigger through Pressable, and its
 *  description is joined to the preview's, which they would replace. */
function Trigger({
  ref,
  said,
  href,
  'aria-describedby': described,
  ...props
}: ComponentProps<'a'> &
  ComponentProps<'button'> & {
    ref?: Ref<HTMLAnchorElement & HTMLButtonElement>
    said: string
  }) {
  const joined = [described, said].filter(Boolean).join(' ')
  return href === undefined ? (
    <button ref={ref} type="button" aria-describedby={joined} {...props} />
  ) : (
    <a ref={ref} href={href} aria-describedby={joined} {...props} />
  )
}

/** The words that carry a claim's or value's evidence, or a note's number,
 *  saying where that evidence is: in words, under the words, and by the
 *  underline's style. Hover, keyboard focus or a long press previews its
 *  places, on the Popover's surface, as Preview does; a click or Enter calls
 *  `onOpen`, else the layout's, else shows the preview. A subject with no place
 *  is plain text. */
export function SourceRef({
  evidence,
  subject,
  children,
  onOpen,
  href,
  linkProps,
  look = 'words',
  label,
  summaryOneLabel = '1 place',
  summaryManyLabel = '{count} places',
  summaryPageLabel = 'page {page} only, no exact place',
  summaryMissingLabel = 'not found in the paper',
  moreLabel = 'and {count} more',
  ...words
}: SourceRefProps) {
  usePressableStyle()
  const layout = useContext(LayoutContext)
  const said = useId()
  const overlay = useOverlayState('popover')
  const found = evidence.links
    .filter((link) => link.subject === subject)
    .flatMap(({ place: id }) => evidence.places.filter((p) => p.id === id))
    .map((place) => ({
      place,
      resolution: resolutionOf(place, layout?.landed?.(place.id)),
    }))
  const shown =
    look === 'note' ? (
      <sup className="mc-source-ref-note">[{children}]</sup>
    ) : (
      children
    )
  if (!found.length) return shown
  const ranked = ORDER.flatMap((rank) =>
    found.filter(({ resolution }) => resolution === rank),
  )
  const located = ranked.filter(
    ({ resolution }) => resolution === 'exact' || resolution === 'approximate',
  ).length
  const pages = [
    ...new Set(
      ranked
        .filter(({ resolution }) => resolution === 'page')
        .map(({ place }) => pageOf(place)),
    ),
  ]
    .filter((page) => page !== undefined)
    .sort((a, b) => a - b)
  const state = located ? 'located' : pages.length ? 'page' : 'missing'
  const summary = located
    ? located === 1
      ? summaryOneLabel
      : summaryManyLabel.replace('{count}', formatCount(located))
    : pages.length
      ? summaryPageLabel.replace('{page}', pages.join(', '))
      : summaryMissingLabel
  const more = ranked.length - PREVIEWED
  const open = (element: HTMLElement) => {
    if (onOpen) onOpen(subject)
    else if (layout)
      layout.open({
        subject,
        name: label ?? element.textContent ?? '',
        summary,
        element,
      })
    else overlay.onOpenChange(true)
  }

  return (
    <>
      <PreviewTrigger {...overlay}>
        <Pressable
          onPress={
            href === undefined
              ? ({ target }) => open(target as HTMLElement)
              : undefined
          }
        >
          <Trigger
            // An anchor's `type` is a MIME type, a button's is not: the Trigger's
            // props type both.
            {...(href === undefined ? undefined : (linkProps as object))}
            said={said}
            href={href}
            className="mc-source-ref"
            data-state={state}
            aria-current={layout?.current === subject ? 'true' : undefined}
            aria-label={label}
          >
            {shown}
          </Trigger>
        </Pressable>
        <Popover
          {...panel({ surface: true, className: 'mc-source-ref-preview' })}
          style={
            { zIndex: undefined, '--trigger-width': '0px' } as CSSProperties
          }
        >
          <p className="mc-source-ref-summary">{summary}</p>
          {ranked.slice(0, PREVIEWED).map(({ place, resolution }) => (
            <Excerpt
              key={place.id}
              place={place}
              source={evidence.sources.find((s) => s.sha256 === place.source)}
              resolution={resolution}
              {...words}
            />
          ))}
          {more > 0 && (
            <p className="mc-source-ref-more">
              {moreLabel.replace('{count}', formatCount(more))}
            </p>
          )}
        </Popover>
      </PreviewTrigger>
      <span id={said} className="mc-source-ref-said">
        {summary}
      </span>
    </>
  )
}
