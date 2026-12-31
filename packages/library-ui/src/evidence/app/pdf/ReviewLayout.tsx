import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button } from '../../../input/Button.js'
import { cn } from '../../../ground/cn.js'
import { formatCount } from '../../../ground/count.js'
import { SplitView } from '../../../layout/app/SplitView.js'
import { Excerpt } from '../../Excerpt.js'
import {
  resolutionOf,
  type Evidence,
  type Place,
  type Resolution,
} from '../../model.js'
import { Backlinks } from '../Backlinks.js'
import { LayoutContext, type Layout, type Opening } from '../context.js'
import type { SourceRefWords } from '../SourceRef.js'
import {
  Paper,
  PaperDrawer,
  placesOf,
  saidOf,
  targetOf,
  useLanded,
  useNarrow,
} from './pane.js'
import type { PdfAnchor, PdfMark } from './index.js'

/** Where the reader found a place of the subject open. */
export type ReviewLanding = {
  subject: string
  place: string
  resolution: Resolution
}

/** What the aside draws for: the place open now, as far as the reader has
 *  found it, or `undefined` while nothing is open. */
export type ReviewAside = (open: ReviewLanding | undefined) => ReactNode

type ReviewLayoutProps = SourceRefWords & {
  evidence: Evidence
  /** The work; its SourceRefs open here. */
  children: ReactNode
  /** Names the work's pane. */
  label: string
  /** SplitView's. */
  storageKey: string
  /** A subject, controlled when given, `undefined` too; with `onOpenChange`. */
  open?: string
  onOpenChange?: (subject: string) => void
  /** Told where the paper's reader found the place the pane shows, once the
   *  paper is read, so a list beside it can show the same landing. A place
   *  whose paper cannot be read is not reported: the list keeps the declared
   *  one. */
  onLanded?: (landing: ReviewLanding) => void
  /** As PdfReader's: a text selection in the paper shown, once ended, as an
   *  anchor with no body; its target.source.sha256 names that paper. null
   *  once it is gone, including when the paper switches or closes. */
  onSelect?: (anchor: PdfAnchor | null) => void
  /** On its root, to size it. */
  className?: string
  /** The paper pane's name, and its drawer's. */
  paperLabel?: string
  hintLabel?: string
  /** `{n}` and `{count}` stand for the place's number and the places. */
  positionLabel?: string
  previousLabel?: string
  nextLabel?: string
  alsoCitedLabel?: string
  noPaperLabel?: string
  closeLabel?: string
} & (
    | { aside?: undefined; asideLabel?: undefined }
    | {
        /** A second pane after the paper, drawn for the place open. */
        aside: ReviewAside
        /** Names the aside's pane. */
        asideLabel: string
      }
  )

/** A review beside its paper: the work on the start side, and on the end side
 *  the paper at the place of the subject open, with that place's Excerpt and
 *  what else cites it. A SourceRef in the work with no `onOpen` opens its
 *  subject here, marks all its places in the paper of the first, and Previous
 *  and Next step through them, switching paper where a place is in another
 *  source. An `aside` sits after the paper, each pane scrolling on its own,
 *  and stacks under it where the two share under 40rem. Under 40rem of its
 *  own width the work stands alone and the paper, with its aside, opens in a
 *  drawer. */
export function ReviewLayout(props: ReviewLayoutProps) {
  const {
    evidence,
    children,
    label,
    storageKey,
    open,
    onOpenChange,
    onLanded,
    onSelect,
    className,
    paperLabel = 'The paper',
    hintLabel = 'Open an underlined reference to see where the paper says it.',
    positionLabel = 'Place {n} of {count}',
    previousLabel = 'Previous',
    nextLabel = 'Next',
    alsoCitedLabel = 'Also cited by',
    noPaperLabel = 'No copy of this paper to show',
    closeLabel = 'Close',
    aside,
    asideLabel,
    ...words
  } = props
  const root = useRef<HTMLDivElement>(null)
  const pane = useRef<HTMLDivElement>(null)
  const side = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLParagraphElement>(null)
  const narrow = useNarrow(root)
  const [own, setOwn] = useState<string>()
  const [placeId, setPlaceId] = useState<string>()
  const [jump, setJump] = useState(0)
  const [opener, setOpener] = useState<HTMLElement>()
  const [focusLine, setFocusLine] = useState(0)

  const controlled = 'open' in props
  const subject = evidence.subjects.find(
    (s) => s.id === (controlled ? open : own),
  )
  const said = saidOf(subject)
  // A subject another app, ref or Backlinks row opened starts at its first place.
  const [seen, setSeen] = useState(subject?.id)
  if (seen !== subject?.id) {
    setSeen(subject?.id)
    setPlaceId(undefined)
    setJump((n) => n + 1)
  }
  const places = placesOf(evidence, subject?.id)
  const current = places.find(({ id }) => id === placeId) ?? places[0]
  const shown =
    evidence.sources.find((s) => s.sha256 === current?.source) ??
    evidence.sources.find((s) => s.pdf)
  const landed = useLanded(evidence, shown)
  const resolution = current && resolutionOf(current, landed[current.id])
  const target = current && targetOf(current, resolution!)
  const position = (place: Place) =>
    positionLabel
      .replace('{n}', formatCount(places.indexOf(place) + 1))
      .replace('{count}', formatCount(places.length))
  const marks = places.flatMap((place): PdfMark[] =>
    place.source === shown?.sha256 && place.anchor
      ? [{ id: place.id, anchor: place.anchor, label: position(place) }]
      : [],
  )

  const told = useRef(onLanded)
  told.current = onLanded
  // Only once the reader has read the paper, or the place has no anchor to
  // find: before, the resolution is the declared one.
  const found =
    current &&
    (landed[current.id] !== undefined || current.anchor === undefined)
  useEffect(() => {
    if (subject && current && resolution && found)
      told.current?.({ subject: subject.id, place: current.id, resolution })
  }, [subject?.id, current?.id, resolution, found])

  const layout = useMemo<Layout>(
    () => ({
      open: ({ subject: opened, element }: Opening) => {
        setOwn(opened)
        setPlaceId(placesOf(evidence, opened)[0]?.id)
        setJump((n) => n + 1)
        onOpenChange?.(opened)
        if (pane.current?.contains(element) || side.current?.contains(element))
          setFocusLine((n) => n + 1)
        else if (narrow) setOpener(element)
      },
      current: subject?.id,
      landed: (id) => landed[id],
    }),
    [evidence, onOpenChange, narrow, subject?.id, landed],
  )
  useEffect(() => {
    if (!narrow) setOpener(undefined)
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
        <div className="mc-review-head">
          <div aria-live="polite" aria-atomic="true" className="mc-review-now">
            {subject && current ? (
              <p ref={line} tabIndex={-1} className="mc-review-subject">
                {said}
              </p>
            ) : (
              <p>{hintLabel}</p>
            )}
            <p className="mc-review-position">{current && position(current)}</p>
          </div>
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
        onSelect={onSelect}
        noPaperLabel={noPaperLabel}
      />
    </div>
  )
  const ends = aside ? (
    <SplitView
      start={paper}
      end={
        <div ref={side} className="mc-review-aside">
          {aside(
            subject && current && resolution
              ? { subject: subject.id, place: current.id, resolution }
              : undefined,
          )}
        </div>
      }
      startLabel={paperLabel}
      endLabel={asideLabel}
      storageKey={`${storageKey}-aside`}
      narrow="stack"
      className="mc-review-sides"
    />
  ) : (
    paper
  )

  return (
    <LayoutContext value={layout}>
      <div
        ref={root}
        data-narrow={narrow || undefined}
        className={cn('mc-review-layout', className)}
      >
        <SplitView
          start={children}
          end={narrow ? null : ends}
          startLabel={label}
          endLabel={aside ? undefined : paperLabel}
          storageKey={storageKey}
        />
        {narrow && (
          <PaperDrawer
            opener={opener}
            onClose={() => setOpener(undefined)}
            label={paperLabel}
            closeLabel={closeLabel}
          >
            {ends}
          </PaperDrawer>
        )}
      </div>
    </LayoutContext>
  )
}
