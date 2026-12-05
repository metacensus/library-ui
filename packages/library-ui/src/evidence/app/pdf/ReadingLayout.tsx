import { useMemo, useState, type ReactNode } from 'react'
import { Button } from '../../../controls/Button.js'
import { Dialog } from '../../../surfaces/app/Dialog.js'
import { quadsOf } from '../../pdf/geometry.js'
import { Excerpt, type ExcerptWords } from '../../Excerpt.js'
import {
  pageOf,
  resolutionOf,
  type Evidence,
  type Place,
  type Resolution,
  type Source,
} from '../../model.js'
import { LayoutContext, type Layout, type Opening } from '../context.js'
import { Paper, PaperDrawer, placesOf, saidOf, targetOf } from './pane.js'
import { PdfPage } from './PdfPage.js'
import type { PdfResolution } from './index.js'

type ReadingLayoutProps = ExcerptWords & {
  evidence: Evidence
  /** The report; its SourceRefs open here. */
  children: ReactNode
  openPaperLabel?: string
  /** The paper Drawer's name. */
  paperLabel?: string
  /** The Dialog's and the Drawer's. */
  closeLabel?: string
}

/** What a place shows of its paper: a crop of its passage, its whole page
 *  where only the page is known, nothing where nothing was found or there is
 *  no file. A reanchored passage is cropped where the file in hand has it. */
function Crop({
  place,
  source,
  resolution,
  found,
  label,
  onResolve,
}: {
  place: Place
  source?: Source
  resolution: Resolution
  found?: PdfResolution
  label: string
  onResolve: (resolutions: PdfResolution[]) => void
}) {
  const pdf = source?.pdf
  const anchor = found?.anchor ?? place.anchor
  const start = anchor && quadsOf(anchor)[0]
  const page = pageOf(place)
  if (!pdf) return null
  if (
    anchor &&
    start &&
    (resolution === 'exact' || resolution === 'approximate')
  )
    return (
      <PdfPage
        source={pdf}
        page={start.page}
        crop={anchor}
        marks={[{ id: place.id, anchor: place.anchor!, label }]}
        onResolve={onResolve}
      />
    )
  return resolution !== 'missing' && page !== undefined ? (
    <PdfPage source={pdf} page={page} />
  ) : null
}

/** A finished report, clean: a SourceRef of the `note` look in it opens a
 *  Dialog titled by its name, saying the subject and its summary, then per
 *  place its Excerpt with a crop of the page. "Open the paper here" closes the
 *  Dialog and opens the paper in a Drawer at that place, marked, and closing
 *  the Drawer returns focus to the note. Nothing fetches a paper until a note
 *  is opened. It renders no element of its own, so the report's markup stays
 *  the app's; doing a review beside its paper is ReviewLayout. */
export function ReadingLayout({
  evidence,
  children,
  openPaperLabel = 'Open the paper here',
  paperLabel = 'The paper',
  closeLabel = 'Close',
  ...excerptWords
}: ReadingLayoutProps) {
  const [note, setNote] = useState<Opening>()
  const [paper, setPaper] = useState<{
    place: Place
    said: string
    opener: HTMLElement
  }>()
  // Kept for the layout's life, so a lowered badge stays lowered.
  const [found, setFound] = useState<Record<string, PdfResolution>>({})
  const layout = useMemo<Layout>(
    () => ({
      // A click leaves the ref unfocused in WebKit, and the Dialog returns
      // focus to what held it when it opened.
      open: (opening) => {
        opening.element.focus()
        setNote(opening)
      },
      landed: (id) => found[id]?.status,
    }),
    [found],
  )
  const onResolve = (resolutions: PdfResolution[]) =>
    setFound((all) => ({
      ...all,
      ...Object.fromEntries(resolutions.map((r) => [r.id, r])),
    }))
  const said =
    saidOf(evidence.subjects.find(({ id }) => id === note?.subject)) ?? ''
  const resolutionIn = (place: Place) =>
    resolutionOf(place, found[place.id]?.status)
  const shown = paper && {
    source: evidence.sources.find((s) => s.sha256 === paper.place.source),
    resolution: resolutionIn(paper.place),
  }

  return (
    <LayoutContext value={layout}>
      {children}
      <Dialog
        open={note !== undefined}
        onClose={() => setNote(undefined)}
        title={note?.name ?? ''}
        closeLabel={closeLabel}
        className="mc-reading-note"
      >
        {note && (
          <>
            <p>{said}</p>
            <p>{note.summary}</p>
            <ul className="mc-reading-places">
              {placesOf(evidence, note.subject).map((place) => {
                const source = evidence.sources.find(
                  (s) => s.sha256 === place.source,
                )
                const resolution = resolutionIn(place)
                return (
                  <li key={place.id} className="mc-reading-place">
                    <Excerpt
                      place={place}
                      source={source}
                      resolution={resolution}
                      {...excerptWords}
                    >
                      <Crop
                        place={place}
                        source={source}
                        resolution={resolution}
                        found={found[place.id]}
                        label={said}
                        onResolve={onResolve}
                      />
                    </Excerpt>
                    {source?.pdf && (
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setPaper({ place, said, opener: note.element })
                          setNote(undefined)
                        }}
                      >
                        {openPaperLabel}
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Dialog>
      <PaperDrawer
        opener={paper?.opener}
        onClose={() => setPaper(undefined)}
        label={paperLabel}
        closeLabel={closeLabel}
      >
        {paper && shown && (
          <Paper
            source={shown.source}
            marks={
              paper.place.anchor
                ? [
                    {
                      id: paper.place.id,
                      anchor: paper.place.anchor,
                      label: paper.said,
                    },
                  ]
                : []
            }
            current={paper.place.id}
            target={targetOf(paper.place, shown.resolution)}
            jump={0}
            noPaperLabel=""
          />
        )}
      </PaperDrawer>
    </LayoutContext>
  )
}
