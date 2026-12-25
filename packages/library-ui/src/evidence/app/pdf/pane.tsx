import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import { Dialog } from '../../../containers/app/Dialog.js'
import type { Landing } from '../../pdf/source.js'
import type {
  Evidence,
  Place,
  Resolution,
  Source,
  Subject,
} from '../../model.js'
import { pageOf } from '../../model.js'
import { open } from './document.js'
import { PdfReader } from './PdfReader.js'
import type { PdfAnchor, PdfMark, PdfTarget } from './index.js'
import { resolve } from './resolve.js'

/** The places a subject links to, once each, in link order. */
export const placesOf = (
  { links, places }: Evidence,
  subject?: string,
): Place[] =>
  [...new Set(links.filter((l) => l.subject === subject).map((l) => l.place))]
    .map((id) => places.find((place) => place.id === id))
    .filter((place) => place !== undefined)

/** A subject in words: "label: text", or the sentence. */
export const saidOf = (subject?: Subject) =>
  subject?.label ? `${subject.label}: ${subject.text}` : subject?.text

/** Where the paper scrolls to for a place: its mark, its page, or nowhere. */
export function targetOf(
  place: Place,
  resolution: Resolution,
): PdfTarget | undefined {
  const page = pageOf(place)
  return resolution === 'exact' || resolution === 'approximate'
    ? { mark: place.id }
    : resolution === 'page' && page !== undefined
      ? { page }
      : undefined
}

/** SplitView's stacking width, which its CSS names in rem: 40rem. */
const NARROW = 40

/** Whether the element's own inline size is under SplitView's stacking width. */
export function useNarrow(ref: RefObject<Element | null>) {
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const em = parseFloat(getComputedStyle(document.documentElement).fontSize)
    // A hidden panel is 0 wide: it keeps the form it had.
    const observer = new ResizeObserver(([entry]) => {
      const { width } = entry!.contentRect
      if (width) setNarrow(width < NARROW * em)
    })
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return narrow
}

/** Where each anchored place of the papers given landed in the file in hand,
 *  kept for the layout's life so a lowered badge stays lowered once a paper
 *  switches away. */
export function useLanded(
  evidence: Evidence,
  ...papers: (Source | undefined)[]
) {
  const [landed, setLanded] = useState<Record<string, Landing>>({})
  const key = [
    ...new Set(papers.flatMap((paper) => (paper?.pdf ? [paper.sha256] : []))),
  ]
    .sort()
    .join()
  useEffect(() => {
    let live = true
    const leases = evidence.sources.flatMap((source) => {
      if (!source.pdf || !key.split(',').includes(source.sha256)) return []
      const marks = evidence.places.flatMap(
        ({ id, source: sha256, anchor }): PdfMark[] =>
          sha256 === source.sha256 && anchor ? [{ id, anchor, label: id }] : [],
      )
      if (!marks.length) return []
      const lease = open(source.pdf)
      Promise.all([lease.document, lease.sha256])
        .then(([document, sha256]) => resolve(marks, document, sha256))
        .then(
          (resolutions) =>
            live &&
            setLanded((all) => ({
              ...all,
              ...Object.fromEntries(resolutions.map((r) => [r.id, r.status])),
            })),
          // The reader beside it says why the paper did not open.
          () => {},
        )
      return [lease]
    })
    return () => {
      live = false
      for (const lease of leases) lease.release()
    }
  }, [evidence, key])
  return landed
}

/** A paper under its title and cite, or in words that there is none to show. */
export function Paper({
  source,
  marks,
  current,
  target,
  jump,
  onMarkActivate,
  onSelect,
  noPaperLabel,
}: {
  source?: Source
  marks: PdfMark[]
  current?: string
  target?: PdfTarget
  jump?: number
  /** Makes the marks buttons. */
  onMarkActivate?: (id: string) => void
  /** PdfReader's. */
  onSelect?: (anchor: PdfAnchor | null) => void
  /** Said in place of a paper that has no file; without it, nothing is. */
  noPaperLabel?: string
}) {
  return (
    <div className="mc-paper">
      {source && (
        <p className="mc-paper-source">
          {source.title} <span>{source.cite}</span>
        </p>
      )}
      {source?.pdf ? (
        <PdfReader
          key={source.sha256}
          source={source.pdf}
          marks={marks}
          current={current}
          target={target}
          jump={jump}
          onMarkActivate={onMarkActivate}
          onSelect={onSelect}
          className="mc-paper-reader"
        />
      ) : (
        noPaperLabel && <p>{noPaperLabel}</p>
      )}
    </div>
  )
}

/** The paper in an end-edge Dialog, open while it holds the `opener` that asked for it.
 *  A new opener takes focus first, which a click leaves on the page in WebKit,
 *  so the Dialog returns focus to it on close. Its opener stays fixed while it
 *  is open; what opens from inside it opens there. */
export function PaperDrawer({
  opener,
  onClose,
  label,
  closeLabel,
  children,
}: {
  opener?: HTMLElement
  onClose: () => void
  label: string
  closeLabel: string
  children: ReactNode
}) {
  const [asked, setAsked] = useState(false)
  useEffect(() => {
    opener?.focus()
    setAsked(opener !== undefined)
  }, [opener])
  return (
    <Dialog
      side="end"
      open={asked && opener !== undefined}
      onClose={onClose}
      label={label}
      closeLabel={closeLabel}
      className="mc-paper-drawer"
    >
      {children}
    </Dialog>
  )
}
