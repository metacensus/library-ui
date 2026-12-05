import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button } from '../../../controls/Button.js'
import { cn } from '../../../foundations/cn.js'
import { SplitView } from '../../../navigation/app/SplitView.js'
import { Drawer } from '../../../surfaces/app/Drawer.js'
import { Excerpt } from '../../Excerpt.js'
import { pageOf, resolutionOf, type Evidence, type Place } from '../../model.js'
import { Backlinks } from '../Backlinks.js'
import { LayoutContext, type Layout, type Opening } from '../context.js'
import type { SourceRefWords } from '../SourceRef.js'
import { Paper, useLanded, useNarrow } from './pane.js'
import type { PdfMark, PdfTarget } from './index.js'

type ReviewLayoutProps = SourceRefWords & {
  evidence: Evidence
  /** The work; its SourceRefs open here. */
  children: ReactNode
  /** Names the work's pane. */
  label: string
  /** SplitView's. */
  storageKey: string
  /** A subject, controlled; with `onOpenChange`. */
  open?: string
  onOpenChange?: (subject: string) => void
  /** On its root, to size it. */
  className?: string
  /** The paper pane's name, and its Drawer's. */
  paperLabel?: string
  hintLabel?: string
  /** `{n}` and `{count}` stand for the place's number and the places. */
  positionLabel?: string
  previousLabel?: string
  nextLabel?: string
  alsoCitedLabel?: string
  noPaperLabel?: string
  closeLabel?: string
}

/** The places a subject links to, once each, in link order. */
const placesOf = ({ links, places }: Evidence, subject?: string): Place[] =>
  [...new Set(links.filter((l) => l.subject === subject).map((l) => l.place))]
    .map((id) => places.find((place) => place.id === id))
    .filter((place) => place !== undefined)

/** A review beside its paper: the work on the start side, and on the end side
 *  the paper at the place of the subject open, with that place's Excerpt and
 *  what else cites it. A SourceRef in the work with no `onOpen` opens its
 *  subject here, marks all its places in the paper of the first, and Previous
 *  and Next step through them, switching paper where a place is in another
 *  source. Under 40rem of its own width the work stands alone and the paper
 *  opens in a Drawer. */
export function ReviewLayout(props: ReviewLayoutProps) {
  const {
    evidence,
    children,
    label,
    storageKey,
    open,
    onOpenChange,
    className,
    paperLabel = 'The paper',
    hintLabel = 'Open an underlined reference to see where the paper says it.',
    positionLabel = 'Place {n} of {count}',
    previousLabel = 'Previous',
    nextLabel = 'Next',
    alsoCitedLabel = 'Also cited by',
    noPaperLabel = 'No copy of this paper to show',
    closeLabel = 'Close',
    ...words
  } = props
  const root = useRef<HTMLDivElement>(null)
  const pane = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLParagraphElement>(null)
  const narrow = useNarrow(root)
  const [own, setOwn] = useState<string>()
  const [placeId, setPlaceId] = useState<string>()
  const [jump, setJump] = useState(0)
  const [drawn, setDrawn] = useState(false)
  const [focusLine, setFocusLine] = useState(0)

  const controlled = 'open' in props
  const subject = evidence.subjects.find(
    (s) => s.id === (controlled ? open : own),
  )
  const said = subject?.label
    ? `${subject.label}: ${subject.text}`
    : subject?.text
  const places = placesOf(evidence, subject?.id)
  const current = places.find(({ id }) => id === placeId) ?? places[0]
  const shown =
    evidence.sources.find((s) => s.sha256 === current?.source) ??
    evidence.sources.find((s) => s.pdf)
  const landed = useLanded(evidence, shown)
  const resolution = current && resolutionOf(current, landed[current.id])
  const page = current && pageOf(current)
  const target: PdfTarget | undefined =
    resolution === 'exact' || resolution === 'approximate'
      ? { mark: current!.id }
      : resolution === 'page' && page !== undefined
        ? { page }
        : undefined
  const position = (place: Place) =>
    positionLabel
      .replace('{n}', String(places.indexOf(place) + 1))
      .replace('{count}', String(places.length))
  const marks = places.flatMap((place): PdfMark[] =>
    place.source === shown?.sha256 && place.anchor
      ? [{ id: place.id, anchor: place.anchor, label: position(place) }]
      : [],
  )

  const layout = useMemo<Layout>(
    () => ({
      open: ({ subject: opened, element }: Opening) => {
        setOwn(opened)
        setPlaceId(placesOf(evidence, opened)[0]?.id)
        setJump((n) => n + 1)
        onOpenChange?.(opened)
        if (pane.current?.contains(element)) setFocusLine((n) => n + 1)
        else if (narrow) {
          // Focus returns to what held it when the Drawer opened, which a
          // click leaves on the page in WebKit.
          element.focus()
          setDrawn(true)
        }
      },
      current: subject?.id,
      landed: (id) => landed[id],
    }),
    [evidence, onOpenChange, narrow, subject?.id, landed],
  )
  useEffect(() => {
    if (!narrow) setDrawn(false)
  }, [narrow])
  useEffect(() => {
    if (focusLine) line.current?.focus()
  }, [focusLine])

  const step = (by: number) => {
    setPlaceId(
      places[(places.indexOf(current!) + by + places.length) % places.length]!
        .id,
    )
    setJump((n) => n + 1)
  }
  const {
    summaryOneLabel,
    summaryManyLabel,
    summaryPageLabel,
    summaryMissingLabel,
    moreLabel,
    ...excerptWords
  } = words
  const summaries = {
    summaryOneLabel,
    summaryManyLabel,
    summaryPageLabel,
    summaryMissingLabel,
    moreLabel,
  }
  const paper = (
    <div ref={pane} className="mc-review-pane">
      <div className="mc-review-strip">
        {subject && current ? (
          <p ref={line} tabIndex={-1} className="mc-review-subject">
            {said}
          </p>
        ) : (
          <p>{hintLabel}</p>
        )}
        <div className="mc-review-steps">
          <p className="mc-review-position">{current && position(current)}</p>
          <p aria-live="polite" aria-atomic="true" className="mc-review-said">
            {current && `${said}. ${position(current)}`}
          </p>
          {places.length > 1 && (
            <>
              <Button variant="secondary" onClick={() => step(-1)}>
                {previousLabel}
              </Button>
              <Button variant="secondary" onClick={() => step(1)}>
                {nextLabel}
              </Button>
            </>
          )}
        </div>
        {current && (
          <>
            <Excerpt
              place={current}
              source={evidence.sources.find((s) => s.sha256 === current.source)}
              resolution={resolution}
              {...excerptWords}
            />
            <Backlinks
              evidence={evidence}
              place={current.id}
              except={subject!.id}
              label={alsoCitedLabel}
              {...summaries}
              {...excerptWords}
            />
          </>
        )}
      </div>
      <Paper
        source={shown}
        marks={marks}
        current={current?.id}
        target={target}
        jump={jump}
        noPaperLabel={noPaperLabel}
      />
    </div>
  )

  return (
    <LayoutContext value={layout}>
      <div ref={root} className={cn('mc-review-layout', className)}>
        {narrow ? (
          <>
            <section aria-label={label} tabIndex={0} className="mc-review-work">
              {children}
            </section>
            <Drawer
              open={drawn}
              onClose={() => setDrawn(false)}
              label={paperLabel}
              closeLabel={closeLabel}
              className="mc-review-drawer"
            >
              {paper}
            </Drawer>
          </>
        ) : (
          <SplitView
            start={children}
            end={paper}
            startLabel={label}
            endLabel={paperLabel}
            storageKey={storageKey}
          />
        )}
      </div>
    </LayoutContext>
  )
}
