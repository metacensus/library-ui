import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Button } from '../../../input/Button.js'
import { cn } from '../../../ground/cn.js'
import { formatCount } from '../../../ground/count.js'
import { Card } from '../../../containers/Card.js'
import { SplitView } from '../../../layout/app/SplitView.js'
import { Excerpt } from '../../Excerpt.js'
import { MatchBadge } from '../../MatchBadge.js'
import {
  pageOf,
  quoteOf,
  resolutionOf,
  type Evidence,
  type Place,
  type Resolution,
} from '../../model.js'
import { Backlinks } from '../Backlinks.js'
import { LayoutContext, type Layout } from '../context.js'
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
import type { PdfMark } from './index.js'

type AuditLayoutProps = SourceRefWords & {
  evidence: Evidence
  /** Names the cards' pane. */
  label: string
  /** The heading level of its cards. */
  level: 2 | 3 | 4 | 5 | 6
  /** SplitView's. */
  storageKey: string
  /** The paper shown while nothing is open; else the first source with a file. */
  source?: string
  /** On its root, to size it. */
  className?: string
  /** The paper pane's name, and its drawer's. */
  paperLabel?: string
  hintLabel?: string
  showLabel?: string
  citedLabel?: string
  /** `{page}` and `{subject}` stand for the page and the subject. */
  knownPageLabel?: string
  /** `{subject}` stands for the subject. */
  knownNothingLabel?: string
  /** `{place}` stands for the place in words, `{count}` for the subjects citing it. */
  markLabel?: string
  /** `{place}` stands for the place in words. */
  uncitedLabel?: string
  /** `{page}` stands for the page. */
  placeLabel?: string
  noPaperLabel?: string
  closeLabel?: string
}

/** The subjects linked to a place, once each. */
const citing = ({ links }: Evidence, place: string) =>
  new Set(links.filter((link) => link.place === place).map((l) => l.subject))

/** A place in words: its quote, what it describes, else its page. */
const wordsOf = (place: Place, placeLabel: string) =>
  quoteOf(place)?.exact ??
  place.describes ??
  placeLabel.replace('{page}', String(pageOf(place)))

const located = (resolution: Resolution) =>
  resolution === 'exact' || resolution === 'approximate'

/** Every place of a paper marked, and the links run both ways: the start side
 *  holds a Card per subject, its tags the MatchBadge of each place it cites,
 *  and the end side the paper, every anchored place underlined. Hovering or
 *  focusing a card fills its places. "Show in the paper" opens its subject:
 *  the paper scrolls to its first located place, or a sentence says that only
 *  a page, or nothing, is known. A mark activated in the paper shows its
 *  Excerpt and what cites it, and outlines the cards that do; a row there
 *  opens its subject. Under 40rem of its own width the cards stand alone and
 *  the paper opens in a drawer. Checking a review against its paper is this;
 *  doing one is ReviewLayout. */
export function AuditLayout(props: AuditLayoutProps) {
  const {
    evidence,
    label,
    level,
    storageKey,
    source,
    className,
    paperLabel = 'The paper',
    hintLabel = 'Hover a card to light its places, or activate a mark to see what cites it.',
    showLabel = 'Show in the paper',
    citedLabel = 'Cited by',
    knownPageLabel = 'Only page {page} is known for {subject}.',
    knownNothingLabel = 'Nothing in the paper is known for {subject}.',
    markLabel = '{place}: cited by {count}',
    uncitedLabel = '{place}: cited by nothing',
    placeLabel = 'Place on page {page}',
    noPaperLabel = 'No copy of this paper to show',
    closeLabel = 'Close',
    ...words
  } = props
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
  const titles = useId()
  const root = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLParagraphElement>(null)
  const narrow = useNarrow(root)
  const [hovered, setHovered] = useState<string>()
  const [open, setOpen] = useState<string>()
  const [placeId, setPlaceId] = useState<string>()
  const [kept, setKept] = useState<string>()
  const [jump, setJump] = useState(0)
  const [opener, setOpener] = useState<HTMLElement>()
  const [focusLine, setFocusLine] = useState(0)
  const [focusCard, setFocusCard] = useState<{ subject: string }>()

  const subject = evidence.subjects.find(({ id }) => id === open)
  const said = saidOf(subject)
  const places = placesOf(evidence, open)
  const activated = evidence.places.find(({ id }) => id === placeId)
  const paperOf = (sha?: string) =>
    evidence.sources.find(({ sha256 }) => sha256 === sha) ??
    evidence.sources.find(({ pdf }) => pdf)
  // Every paper it may show, read apart from `shown`, which depends on the landings through `pageOnly`.
  const landed = useLanded(
    evidence,
    ...(activated
      ? [paperOf(activated.source)]
      : [
          paperOf(kept ?? source),
          ...places.flatMap((place) =>
            pageOf(place) === undefined ? [] : [paperOf(place.source)],
          ),
        ]),
  )
  // An open subject with no located place scrolls to its first page-only one.
  const pageOnly = activated
    ? undefined
    : places.find((place) => resolutionOf(place, landed[place.id]) === 'page')
  const goal = activated ?? pageOnly
  const shown = paperOf(goal?.source ?? kept ?? source)
  const known = pageOnly
    ? knownPageLabel.replace('{page}', String(pageOf(pageOnly)))
    : knownNothingLabel
  const resolution = goal && resolutionOf(goal, landed[goal.id])
  const count = activated && citing(evidence, activated.id).size

  const show = (id: string) => {
    const first = placesOf(evidence, id).find((place) =>
      located(resolutionOf(place, landed[place.id])),
    )
    setKept(shown?.sha256)
    setOpen(id)
    setPlaceId(first?.id)
    setJump((n) => n + 1)
  }
  const layout = useMemo<Layout>(
    () => ({
      // Only a row of Backlinks opens here, inside the pane.
      open: ({ subject: opened }) => {
        show(opened)
        if (narrow) setFocusLine((n) => n + 1)
        else setFocusCard({ subject: opened })
      },
      current: open,
      landed: (id) => landed[id],
    }),
    [evidence, narrow, open, landed, shown],
  )
  useEffect(() => {
    if (!narrow) setOpener(undefined)
  }, [narrow])
  useEffect(() => {
    if (focusLine) line.current?.focus()
  }, [focusLine])
  useEffect(() => {
    if (focusCard)
      root.current
        ?.querySelector<HTMLElement>(
          `[data-subject="${CSS.escape(focusCard.subject)}"] button`,
        )
        ?.focus()
  }, [focusCard])

  const lit = hovered ?? open
  const marks = useMemo(
    () =>
      evidence.places.flatMap((place): PdfMark[] => {
        if (place.source !== shown?.sha256 || !place.anchor) return []
        const citers = citing(evidence, place.id)
        const names = evidence.subjects
          .filter(({ id }) => citers.has(id))
          .map((s) => s.label ?? s.text)
        return [
          {
            id: place.id,
            anchor: place.anchor,
            label:
              names.join(', ') ||
              uncitedLabel.replace('{place}', wordsOf(place, placeLabel)),
            look: lit && citers.has(lit) ? 'fill' : 'underline',
          },
        ]
      }),
    [evidence, shown, lit, uncitedLabel, placeLabel],
  )
  const cites = (id: string) =>
    evidence.links.some(
      (link) => link.subject === id && link.place === activated?.id,
    )

  const paper = (
    <div className="mc-audit-pane">
      <div className="mc-audit-strip">
        <div aria-live="polite" aria-atomic="true">
          {subject ? (
            <p ref={line} tabIndex={-1} className="mc-audit-subject">
              {activated ? said : known.replace('{subject}', said!)}
            </p>
          ) : activated ? (
            <p>
              {(count ? markLabel : uncitedLabel)
                .replace('{place}', wordsOf(activated, placeLabel))
                .replace('{count}', formatCount(count ?? 0))}
            </p>
          ) : (
            <p>{hintLabel}</p>
          )}
        </div>
        {activated && (
          <>
            <Excerpt
              place={activated}
              source={evidence.sources.find(
                ({ sha256 }) => sha256 === activated.source,
              )}
              resolution={resolution}
              {...excerptWords}
            />
            <Backlinks
              evidence={evidence}
              place={activated.id}
              label={citedLabel}
              {...summaries}
              {...excerptWords}
            />
          </>
        )}
      </div>
      <Paper
        source={shown}
        marks={marks}
        current={activated?.id}
        target={goal && targetOf(goal, resolution!)}
        jump={jump}
        onMarkActivate={(id) => {
          setOpen(undefined)
          setPlaceId(id)
        }}
        noPaperLabel={noPaperLabel}
      />
    </div>
  )
  const cards = (
    <ul className="mc-audit-cards">
      {evidence.subjects.map((s) => {
        const title = `${titles}-${s.id}`
        return (
          <li
            key={s.id}
            data-subject={s.id}
            className={cn(
              open === s.id && 'mc-audit-open',
              cites(s.id) && 'mc-audit-cited',
            )}
            onPointerEnter={() => setHovered(s.id)}
            onPointerLeave={() => setHovered(undefined)}
            onFocus={() => setHovered(s.id)}
            onBlur={() => setHovered(undefined)}
          >
            <Card
              level={level}
              title={<span id={title}>{saidOf(s)}</span>}
              tags={placesOf(evidence, s.id).map((place) => (
                <MatchBadge
                  key={place.id}
                  resolution={resolutionOf(place, landed[place.id])}
                  page={pageOf(place)}
                  exactLabel={excerptWords.badgeExactLabel}
                  approximateLabel={excerptWords.badgeApproximateLabel}
                  pageLabel={excerptWords.badgePageLabel}
                  missingLabel={excerptWords.badgeMissingLabel}
                />
              ))}
              secondaryActions={
                <Button
                  variant="secondary"
                  aria-describedby={title}
                  aria-current={open === s.id || undefined}
                  onClick={({ currentTarget }) => {
                    show(s.id)
                    if (narrow) setOpener(currentTarget)
                  }}
                >
                  {showLabel}
                </Button>
              }
            />
          </li>
        )
      })}
    </ul>
  )

  return (
    <LayoutContext value={layout}>
      <div ref={root} className={cn('mc-audit-layout', className)}>
        {narrow ? (
          <>
            <section aria-label={label} tabIndex={0} className="mc-audit-work">
              {cards}
            </section>
            <PaperDrawer
              opener={opener}
              onClose={() => setOpener(undefined)}
              label={paperLabel}
              closeLabel={closeLabel}
            >
              {paper}
            </PaperDrawer>
          </>
        ) : (
          <SplitView
            start={cards}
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
