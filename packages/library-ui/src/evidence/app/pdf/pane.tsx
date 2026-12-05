import { useEffect, useState, type RefObject } from 'react'
import type { Landing } from '../../pdf/source.js'
import type { Evidence, Source } from '../../model.js'
import { open } from './document.js'
import { PdfReader } from './PdfReader.js'
import type { PdfMark, PdfTarget } from './index.js'
import { resolve } from './resolve.js'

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

/** Where each anchored place of the paper shown landed in the file in hand,
 *  kept for the layout's life so a lowered badge stays lowered once the paper
 *  switches away. */
export function useLanded(evidence: Evidence, shown?: Source) {
  const [landed, setLanded] = useState<Record<string, Landing>>({})
  useEffect(() => {
    if (!shown?.pdf) return
    const marks = evidence.places.flatMap(
      ({ id, source, anchor }): PdfMark[] =>
        source === shown.sha256 && anchor ? [{ id, anchor, label: id }] : [],
    )
    if (!marks.length) return
    const lease = open(shown.pdf)
    let live = true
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
    return () => {
      live = false
      lease.release()
    }
  }, [evidence, shown])
  return landed
}

/** A paper under its title and cite, or in words that there is none to show. */
export function Paper({
  source,
  marks,
  current,
  target,
  jump,
  noPaperLabel,
}: {
  source?: Source
  marks: PdfMark[]
  current?: string
  target?: PdfTarget
  jump: number
  noPaperLabel: string
}) {
  return (
    <div className="mc-review-paper">
      {source && (
        <p className="mc-review-source">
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
          className="mc-review-reader"
        />
      ) : (
        <p>{noPaperLabel}</p>
      )}
    </div>
  )
}
