import type { PageViewport, PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { Button } from '../../../input/Button.js'
import { useShownBusy } from '../../../ground/busy.js'
import { Notice } from '../../../status/Notice.js'
import { typed } from './document.js'
import type { PdfError, PdfMark, PdfPoint, PdfResolution } from './index.js'
import { hit, Marks, place } from './marks.js'
import { enqueue, watch } from './queue.js'
import { resolve } from './resolve.js'
import { inSelection } from './select.js'

/** What a page shows: `viewport` drawn into `width` by `height` CSS px. */
export type View = {
  page: PDFPageProxy
  viewport: PageViewport
  width: number
  height: number
}

export const pageName = (page: number, printed?: string) =>
  printed && printed !== String(page)
    ? `Page ${page}, printed page ${printed}`
    : `Page ${page}`

export const Failed = ({ onRetry }: { onRetry: () => void }) => (
  <Notice
    tone="problem"
    title="This PDF could not be shown."
    action={
      <Button variant="secondary" size="compact" onClick={onRetry}>
        Retry
      </Button>
    }
  />
)

/** The error that ended the latest attempt to load, and the retry that starts the next. */
export function useAttempt(onError?: (error: PdfError) => void) {
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState<PdfError>()
  const fail = (error: unknown) => {
    const failure = typed(error)
    setError(failure)
    onError?.(failure)
  }
  const retry = () => {
    setError(undefined)
    setAttempt((n) => n + 1)
  }
  return { attempt, error, fail, retry }
}

export function useNeared(element: Element | null) {
  const [neared, setNeared] = useState(false)
  useEffect(() => {
    if (element && !neared)
      return watch(element, (near) => near && setNeared(true))
  }, [element, neared])
  return neared
}

/** The marks to draw on `loaded`, each told to `onResolve` and carrying its
 *  fresh anchor where reanchored; undefined until they resolve. */
export function useDrawn(
  marks: PdfMark[],
  loaded: { document: PDFDocumentProxy; sha256: string } | undefined,
  onResolve: ((resolutions: PdfResolution[]) => void) | undefined,
  onError: (error: unknown) => void,
): PdfMark[] | undefined {
  const [resolved, setResolved] = useState<[object, PdfResolution[]]>()
  const resolutions =
    loaded && resolved?.[0] === loaded ? resolved[1] : undefined
  const anchors = JSON.stringify(marks.map(({ id, anchor }) => [id, anchor]))
  useEffect(() => {
    if (!loaded) return
    let live = true
    resolve(marks, loaded.document, loaded.sha256)
      .then((resolutions) => live && setResolved([loaded, resolutions]))
      .catch((error) => live && onError(error))
    return () => {
      live = false
    }
  }, [loaded, anchors])
  useEffect(() => {
    if (resolutions) onResolve?.(resolutions)
  }, [JSON.stringify(resolutions)])
  return useMemo(() => {
    if (!resolutions) return
    const placed = new Map(resolutions.map((r) => [r.id, r]))
    return marks.flatMap((mark) => {
      const { status, anchor = mark.anchor } = placed.get(mark.id) ?? {}
      return status && status !== 'orphan' ? [{ ...mark, anchor }] : []
    })
  }, [marks, resolutions])
}

/** The iOS limit on one canvas; past it a page renders softer. */
const maxPixels = 16_777_216

export function PageView({
  view,
  role,
  name,
  marks,
  current,
  onMarkActivate,
  onPageClick,
  onError,
  root,
}: {
  view?: View
  role: 'img' | 'group' | 'region'
  name: string
  marks: PdfMark[]
  current?: string
  onMarkActivate?: (id: string) => void
  onPageClick?: (point: PdfPoint) => void
  onError: (error: unknown) => void
  /** The box the page scrolls in; absent, the window. */
  root?: Element
}) {
  const cropped = role === 'img'
  const frame = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  // The page the canvas holds a picture of, so the frame pulses until the
  // view's page is painted; a new size of the same page keeps its picture.
  // A pulse that started is held until its minimum is up before the picture
  // is shown.
  const [painted, setPainted] = useState<PDFPageProxy>()
  const holding = useShownBusy(near && !painted)
  const paintedRef = useRef<PDFPageProxy | undefined>(undefined)
  // Drawing the text layer drops a selection in it, so one kept for a
  // selection is drawn again only for a new view.
  const textFor = useRef<View | undefined>(undefined)
  const placed = useMemo(
    () => (view ? place(marks, view.page.pageNumber, view.viewport) : []),
    [marks, view],
  )

  useEffect(() => watch(frame.current!, setNear, root), [root])

  useEffect(() => {
    if (paintedRef.current && paintedRef.current !== view?.page) {
      // Another page, or none yet: clear the old picture, so the pulse shows
      // nothing stale.
      canvas.current!.width = 0
      paintedRef.current = undefined
      setPainted(undefined)
    }
    if (!near || !view) return
    const layer =
      cropped || textFor.current === view ? undefined : text.current!
    return enqueue(
      frame.current!,
      (signal) =>
        draw(view, canvas.current!, layer, signal).then(
          () => {
            if (signal.aborted) return
            paintedRef.current = view.page
            setPainted(view.page)
            if (layer) textFor.current = view
          },
          (error) => {
            if (!signal.aborted) onError(error)
          },
        ),
      root,
    )
  }, [near, view, cropped, root])

  useEffect(() => {
    if (near) return
    canvas.current!.width = 0
    paintedRef.current = undefined
    setPainted(undefined)
    view?.page.cleanup()
    const release = () => {
      if (inSelection(text.current)) return
      document.removeEventListener('selectionchange', release)
      text.current?.replaceChildren()
      textFor.current = undefined
    }
    document.addEventListener('selectionchange', release)
    release()
    return () => document.removeEventListener('selectionchange', release)
  }, [near, view])

  useEffect(() => {
    const shown = canvas.current!
    return () => {
      shown.width = 0
    }
  }, [])

  const click = (event: MouseEvent<HTMLDivElement>) => {
    if (!view || !getSelection()?.isCollapsed) return
    const { left, top } = event.currentTarget.getBoundingClientRect()
    const point: [number, number] = [event.clientX - left, event.clientY - top]
    const under = hit(placed, point)
    if (under) return onMarkActivate?.(under.mark.id)
    const [x, y] = view.viewport.convertToPdfPoint(...point) as [number, number]
    onPageClick?.({ page: view.page.pageNumber, x, y })
  }

  const size = view && { width: view.width, height: view.height }
  return (
    <div
      ref={frame}
      className="mc-pdf-view"
      role={cropped ? undefined : role}
      aria-label={cropped ? undefined : name}
      style={size}
      data-painted={view && painted === view.page && !holding ? '' : undefined}
      data-near={near ? '' : undefined}
      onClick={click}
    >
      <canvas
        ref={canvas}
        role={cropped ? 'img' : undefined}
        aria-label={cropped ? name : undefined}
        aria-hidden={cropped ? undefined : true}
        width={0}
        height={0}
        style={size}
      />
      {!cropped && <div ref={text} />}
      {view && (
        <Marks
          placed={placed}
          width={view.width}
          height={view.height}
          current={current}
          onActivate={onMarkActivate}
        />
      )}
    </div>
  )
}

// Both layers are built detached and swapped in at once, so the page shown
// stays until its replacement is ready.
async function draw(
  { page, viewport, width, height }: View,
  canvas: HTMLCanvasElement,
  text: HTMLElement | undefined,
  signal: AbortSignal,
) {
  const scale = Math.min(
    devicePixelRatio,
    Math.sqrt(maxPixels / (width * height)),
  )
  const raster = document.createElement('canvas')
  raster.width = Math.round(width * scale)
  raster.height = Math.round(height * scale)
  try {
    const task = page.render({
      canvas: raster,
      viewport,
      transform: [scale, 0, 0, scale, 0, 0],
    })
    signal.addEventListener('abort', () => task.cancel())
    await task.promise
    const layer = text && document.createElement('div')
    if (layer) {
      const { TextLayer } = await import('pdfjs-dist')
      if (signal.aborted) return
      layer.className = 'mc-pdf-text'
      layer.dataset.page = String(page.pageNumber)
      layer.style.setProperty(
        '--total-scale-factor',
        String(viewport.scale * viewport.userUnit),
      )
      const built = new TextLayer({
        textContentSource: page.streamTextContent(),
        container: layer,
        viewport,
      })
      signal.addEventListener('abort', () => built.cancel())
      await built.render()
    }
    if (signal.aborted) return
    canvas.width = raster.width
    canvas.height = raster.height
    canvas.getContext('2d')!.drawImage(raster, 0, 0)
    if (layer) text!.replaceChildren(layer)
  } finally {
    raster.width = 0
  }
}
