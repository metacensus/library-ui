import type { PageViewport, PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import {
  type ComponentProps,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { cn } from '../../../ground/cn.js'
import { stillNow } from '../../../ground/still.js'
import type { PdfAnchor } from '../../pdf/anchor.js'
import { pageTexts } from '../../pdf/text.js'
import { open } from './document.js'
import { pagesMatching } from './find.js'
import type { PdfMark, PdfTarget } from './index.js'
import {
  firstPage,
  Matches,
  ReaderRoving,
  readingOrder,
  step,
  toView,
  type Roving,
} from './marks.js'
import type { PdfPage } from './PdfPage.js'
import {
  Failed,
  PageView,
  pageName,
  useAttempt,
  useDrawn,
  useNeared,
} from './page.js'
import { watch } from './queue.js'
import { quadsOn } from './resolve.js'
import {
  apart,
  offset,
  pageAt,
  placeOf,
  restore,
  spot,
  type Offset,
  type Place,
} from './scroll.js'
import { useSelect } from './select.js'
import { Toolbar, within } from './toolbar.js'

type Props = Omit<
  ComponentProps<typeof PdfPage>,
  'page' | 'crop' | 'label' | 'className'
> & {
  /** Scrolled to on load, when its page or mark changes, and when `jump` does:
   *  at once on opening a document, else smoothly unless motion is stopped.
   *  A mark is also scrolled whole into the window, on load too. */
  target?: PdfTarget
  jump?: number
  /** The page under the middle of the view. */
  onPageChange?: (page: { index: number; label?: string }) => void
  /** The frame, which sets the reader's height. */
  className?: string
}

type Loaded = {
  document: PDFDocumentProxy
  sha256: string
  labels: string[] | null
  /** False once released, when its renders end in errors that are no failure. */
  live: () => boolean
}

/** A page, else a mark on it, or an anchor find matched there, reached
 *  smoothly where it `glides`. */
type Goal = {
  page: number
  mark?: string
  anchor?: PdfAnchor
  glides?: boolean
}

/** A glide: the place it ends at, and once asked of the browser, its run. */
type Glide = { place: Place; mark?: string; run?: Run }

/** The offset a smooth scroll was asked for, and how far off it the view
 *  was when asked and at its closest since. */
type Run = { to: { left: number; top: number }; from: number; least: number }

type Match = { page: number; anchor: PdfAnchor }

/** What find has matched so far, and once `done`, whether any page has text. */
type Found = { matches: Match[]; done: boolean; text: boolean }

/** CSS px around and between pages. */
const gap = 8

/** A whole PDF that scrolls inside its frame, with marks on its pages. */
export function PdfReader({
  source,
  marks = [],
  current,
  target,
  jump,
  onPageChange,
  onResolve,
  onMarkActivate,
  onPageClick,
  onSelect,
  onError,
  className,
}: Props) {
  const frame = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const neared = useNeared(box)
  const [loaded, setLoaded] = useState<Loaded>()
  const { attempt, error, fail, retry } = useAttempt(onError)
  const [fetched, setFetched] = useState<Record<number, PDFPageProxy>>({})
  const [zoom, setZoom] = useState(1)
  const [shown, setShown] = useState(1)
  const [said, setSaid] = useState('')
  const [goal, setGoal] = useState<Goal>()
  const reached = useRef<Goal | undefined>(undefined)
  const wanted = useRef<Goal | undefined>(undefined)
  const place = useRef<Place | undefined>(undefined)
  // Where the view stood when `place` was last set; any scroll away is a person's.
  const scrolledTo = useRef<{ top: number; left: number } | undefined>(
    undefined,
  )
  const glide = useRef<Glide | undefined>(undefined)
  // Where a stopped glide leaves the view, until the frame after the stop.
  const held = useRef<{ left: number; top: number } | undefined>(undefined)
  // Ends the watch keeping the mark last shown in the window, as a newer goal
  // or closing the reader does.
  const unwatch = useRef<(() => void) | undefined>(undefined)
  const keepShown = (mark?: string) => {
    unwatch.current?.()
    unwatch.current = mark ? settle(box!, mark) : undefined
  }
  useEffect(() => () => unwatch.current?.(), [])
  // The document whose targets glide: a target it loaded with opens there,
  // and any given it later glides.
  const opened = useRef<Loaded | undefined>(undefined)

  const failOpen = (error: unknown) => loaded?.live() && fail(error)

  // Ends a glide. One under way stops where it is: a smooth scroll to the
  // offset it is at is the one stop all three engines honour, though Firefox
  // still coasts on, so the next frame puts the view back where it is `held`.
  // A scrollbar takes over the scroll itself, so it stops with no hold;
  // `then` runs from where the hold put the view back.
  const stop = ({
    hold = true,
    then,
  }: { hold?: boolean; then?: (at: Offset) => void } = {}) => {
    if (glide.current?.run && box) {
      const at = offset(box)
      box.scrollTo({ ...at, behavior: 'smooth' })
      if (hold) {
        held.current = at
        requestAnimationFrame(() => {
          const to = held.current
          held.current = undefined
          if (!to) return
          box.scrollTo(to.left, to.top)
          then?.(to)
        })
      }
    }
    glide.current = undefined
  }

  // Callers pass new objects each render, so effects key on their contents.
  const file = 'url' in source ? source.url : source.data
  useEffect(() => {
    if (!neared) return
    const lease = open(source)
    let live = true
    Promise.all([lease.document, lease.sha256])
      .then(async ([document, sha256]) => {
        const [first, labels] = await Promise.all([
          document.getPage(1),
          document.getPageLabels(),
        ])
        if (!live) return
        setFetched({ 1: first })
        setLoaded({ document, sha256, labels, live: () => live })
      })
      .catch((error) => live && fail(error))
    return () => {
      live = false
      lease.release()
      place.current = undefined
      stop()
      setLoaded(undefined)
      setFetched({})
    }
  }, [neared, file, source.sha256, attempt])

  // Page 1 comes with the document; the rest are fetched as they near the view.
  const fetch = useMemo(() => {
    if (!loaded) return
    const asked = new Set([1])
    return (n: number) => {
      if (asked.has(n)) return
      asked.add(n)
      loaded.document
        .getPage(n)
        .then(
          (page) =>
            loaded.live() && setFetched((all) => ({ ...all, [n]: page })),
          failOpen,
        )
    }
  }, [loaded])

  const drawn = useDrawn(marks, loaded, onResolve, fail)
  useSelect(box, loaded, onSelect, fail)

  const now = useRef({ zoom, scale: 0 })
  // A pinch or ctrl+wheel in progress: the pages wear a transform until the
  // zoom it ends at is drawn, so no rect is read while it is set.
  const gesture = useRef<
    { ratio: number; at: number; done?: boolean } | undefined
  >(undefined)
  // A new place supersedes a jump still waiting for its page.
  const capture = (at?: number) => {
    // A document closing still has its pages in the DOM, and a place on them
    // would outlive them.
    if (!box || !loaded || !now.current.scale) return
    place.current = placeOf(box, now.current.scale, at)
    scrolledTo.current = { top: box.scrollTop, left: box.scrollLeft }
    // A glide's own scrolling leaves a newer goal waiting for its page.
    if (!glide.current) reached.current = wanted.current
  }
  // A scroll the reader did not make sets the place, even one whose event has
  // yet to fire, so it is read here, before this render changes any size.
  const follow = () => {
    const to = scrolledTo.current
    if (!box || !to || gesture.current) return
    if (
      Math.abs(box.scrollTop - to.top) > 1 ||
      Math.abs(box.scrollLeft - to.left) > 1
    )
      capture()
  }
  follow()

  const first = fetched[1]
  const base = useMemo(() => first?.getViewport({ scale: 1 }), [first])
  const scale = base && width ? (zoom * (width - 2 * gap)) / base.width : 0
  now.current = { zoom, scale }

  useEffect(() => {
    if (!box) return
    // Only the width sets the scale, so a scrollbar's coming or going is no
    // reason to measure the place afresh.
    let wide = 0
    const observer = new ResizeObserver(([entry]) => {
      const { width } = entry!.contentRect
      if (width === wide) return
      wide = width
      capture()
      setWidth(width)
    })
    observer.observe(box)
    return () => observer.disconnect()
  }, [box])

  const go = (
    page: number,
    mark?: string,
    anchor?: PdfAnchor,
    glides?: boolean,
  ) => {
    if (!loaded || !fetch) return
    // A scroll not yet followed came first, so it must not supersede this.
    follow()
    const n = Math.min(loaded.document.numPages, Math.max(1, page))
    fetch(n)
    wanted.current = { page: n, mark, anchor, glides }
    setGoal(wanted.current)
    return wanted.current
  }

  // A mark's page is known once the marks resolve.
  const mark = target && 'mark' in target ? target.mark : undefined
  const to =
    target && 'page' in target
      ? target.page
      : firstPage(drawn?.find(({ id }) => id === mark))
  const targeted = Boolean(target)
  useEffect(() => {
    if (!loaded) return
    if (to) go(to, mark, undefined, opened.current === loaded)
    if (to || !targeted) opened.current = loaded
  }, [loaded, mark, to, jump, targeted])

  // Ahead of the effect below, which marks its goal reached.
  const roving = useRoving(
    drawn,
    fetched,
    current,
    box,
    go,
    (goal) => goal === wanted.current && goal !== reached.current,
  )

  // A glide ends where it was going, which is the reader's place from then on.
  const landed = () => {
    place.current = glide.current!.place
    keepShown(glide.current!.mark)
    glide.current = undefined
  }

  // Before paint, after every change of size: to a goal, once its mark's page
  // is fetched, else back to the reader's place. A glide keeps the place it
  // passes, so a page drawn on the way shifts nothing, and is asked again
  // whenever that place's restoring stops it or its end moves.
  useLayoutEffect(() => {
    if (!box || !scale || (gesture.current && !gesture.current.done)) return
    const page = goal && fetched[goal.page]
    let arrived: string | undefined
    if (
      goal &&
      goal !== reached.current &&
      (page || !(goal.mark || goal.anchor))
    ) {
      reached.current = goal
      keepShown()
      const end = aim(box, goal, scale, drawn ?? [], page)
      stop()
      if (goal.glides && !stillNow())
        glide.current = { place: end, mark: goal.mark }
      else {
        place.current = end
        arrived = goal.mark
      }
    }
    if (gesture.current) {
      sheet.current!.style.transform = ''
      gesture.current = undefined
    }
    const stopped = place.current && restore(box, place.current, scale)
    place.current ??= placeOf(box, scale)
    if (arrived) keepShown(arrived)
    const glided = glide.current
    if (glided) {
      const to = spot(box, glided.place, scale)
      const gap = apart(offset(box), to)
      if (gap < 1) landed()
      else if (stopped || !glided.run || apart(glided.run.to, to) >= 0.5) {
        glided.run = { to, from: gap, least: gap }
        box.scrollTo({ ...to, behavior: 'smooth' })
      }
    }
    // A stop this effect followed holds where it left the view, or no glide.
    if (held.current) held.current = glide.current ? undefined : offset(box)
    scrolledTo.current = { top: box.scrollTop, left: box.scrollLeft }
    setShown(pageAt(box, box.clientHeight / 2))
  }, [box, scale, fetched, goal])

  const scrolled = () => {
    if (!box || !scale || gesture.current) return
    follow()
    const run = glide.current?.run
    if (run) {
      const gap = apart(offset(box), run.to)
      // A browser may land a smooth scroll on a whole px.
      if (gap < 1) landed()
      // Once it has closed in, a scroll away from the end is another's, and
      // the glide stops for it.
      else if (run.least < run.from && gap > run.least + 1) stop()
      else run.least = Math.min(run.least, gap)
    }
    setShown(pageAt(box, box.clientHeight / 2))
  }

  useEffect(() => {
    if (!loaded) return
    onPageChange?.({ index: shown, label: loaded.labels?.[shown - 1] })
    const settled = setTimeout(
      () => setSaid(`Page ${shown} of ${loaded.document.numPages}`),
      500,
    )
    return () => clearTimeout(settled)
  }, [shown, loaded])

  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Found>()
  const [at, setAt] = useState(0)
  const [stepped, setStepped] = useState(0)
  const texts = useMemo(() => loaded && pageTexts(loaded.document), [loaded])
  // A new query, or document, aborts the search in progress.
  useEffect(() => {
    setAt(0)
    setFound(undefined)
    if (!loaded || !texts || !query) return
    const aborted = new AbortController()
    const matches: Match[] = []
    let text = false
    void (async () => {
      for await (const { page, matches: here, text: read } of pagesMatching(
        texts,
        loaded.document.numPages,
        loaded.sha256,
        query,
        aborted.signal,
      )) {
        text ||= read
        if (!here.length) continue
        matches.push(...here.map((anchor) => ({ page, anchor })))
        setFound({ matches: [...matches], done: false, text })
      }
      if (!aborted.signal.aborted) setFound({ matches, done: true, text })
    })().catch((error) => aborted.signal.aborted || failOpen(error))
    return () => aborted.abort()
  }, [loaded, texts, query])

  const matched = found?.matches[at]
  useEffect(() => {
    if (matched) go(matched.page, undefined, matched.anchor, true)
  }, [matched, stepped])
  const step = (by: number) => {
    const count = found?.matches.length
    if (!count) return
    setAt((at) => (at + by + count) % count)
    setStepped((n) => n + 1)
  }
  const findings = useMemo(() => {
    const pages = new Map<number, PdfAnchor[]>()
    for (const { page, anchor } of found?.matches ?? [])
      pages.set(page, [...(pages.get(page) ?? []), anchor])
    return pages
  }, [found])
  const count = !found?.done
    ? ''
    : !found.text
      ? 'This PDF has no searchable text'
      : found.matches.length
        ? `${at + 1} of ${found.matches.length}`
        : 'No matches'

  // Ctrl or Cmd+F, while focus is in the reader, goes to its find.
  useEffect(() => {
    const reader = frame.current!
    const key = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== 'f' ||
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        event.shiftKey
      )
        return
      const field = reader.querySelector<HTMLInputElement>(
        '.mc-pdf-toolbar input[type="search"]',
      )
      if (!field) return
      event.preventDefault()
      field.focus()
      field.select()
    }
    reader.addEventListener('keydown', key)
    return () => reader.removeEventListener('keydown', key)
  }, [])

  const zoomTo = (to: number) => {
    stop()
    capture()
    setZoom(within(to))
  }

  // A person's press or key ends a glide where it is. Their wheel or touch
  // ends the browser's scroll itself, so only the glide is dropped.
  useEffect(() => {
    if (!box) return
    // A ctrl+wheel is a zoom, which stops the glide itself.
    const drop = (event: Event) => {
      if ((event as WheelEvent).ctrlKey) return
      glide.current = undefined
      held.current = undefined
    }
    const press = (event: PointerEvent) =>
      stop({
        hold:
          event.target !== box ||
          (event.offsetX < box.clientWidth && event.offsetY < box.clientHeight),
      })
    // A key that scrolls the view, pressed mid-glide, scrolls from where the
    // glide stops, as it would have from a still view.
    const key = (event: KeyboardEvent) => {
      const by =
        glide.current?.run && !event.defaultPrevented && !owned(event)
          ? keyScroll(event, box)
          : undefined
      if (!by) return stop()
      event.preventDefault()
      stop({
        then: (at) =>
          box.scrollTo({
            left: at.left + by.left,
            top: at.top + by.top,
            behavior: stillNow() ? 'instant' : 'smooth',
          }),
      })
    }
    const scrolls = ['wheel', 'touchstart']
    box.addEventListener('pointerdown', press)
    box.addEventListener('keydown', key)
    for (const type of scrolls) box.addEventListener(type, drop)
    return () => {
      box.removeEventListener('pointerdown', press)
      box.removeEventListener('keydown', key)
      for (const type of scrolls) box.removeEventListener(type, drop)
    }
  }, [box])

  // Pinch and ctrl+wheel scale the pages by a transform, from the view's top,
  // then zoom once the gesture ends.
  useEffect(() => {
    if (!box) return
    let span = 0
    let idle: ReturnType<typeof setTimeout> | undefined
    // The page keeps ctrl+wheel and pinch from the browser, so they stop a
    // glide here.
    const preview = (by: number, at: number) => {
      if (gesture.current?.done) return
      stop()
      if (!gesture.current) capture(at)
      const { zoom } = now.current
      const ratio = within(zoom * by) / zoom
      gesture.current = { ratio, at }
      const pages = sheet.current!
      pages.style.transformOrigin = `${box.scrollLeft + at}px ${box.scrollTop}px`
      pages.style.transform = `scale(${ratio})`
    }
    // The layout effect drawing the new zoom takes the transform off.
    const commit = () => {
      const { zoom } = now.current
      const to = within(zoom * gesture.current!.ratio)
      if (to === zoom) {
        sheet.current!.style.transform = ''
        gesture.current = undefined
      } else {
        gesture.current!.done = true
        setZoom(to)
      }
    }
    const left = (x: number) => x - box.getBoundingClientRect().left
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey || !sheet.current) return
      event.preventDefault()
      preview(
        (gesture.current?.ratio ?? 1) * Math.exp(-event.deltaY / 200),
        left(event.clientX),
      )
      clearTimeout(idle)
      idle = setTimeout(commit, 200)
    }
    const touch = (event: TouchEvent) => {
      const [a, b] = [event.touches[0], event.touches[1]]
      if (a && b && !event.touches[2] && sheet.current) {
        event.preventDefault()
        const apart = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
        if (span) preview(apart / span, left((a.clientX + b.clientX) / 2))
        else span = apart
      } else if (span) {
        span = 0
        commit()
      }
    }
    const touches = ['touchstart', 'touchmove', 'touchend', 'touchcancel']
    box.addEventListener('wheel', wheel, { passive: false })
    for (const type of touches)
      box.addEventListener(type, touch as EventListener, { passive: false })
    return () => {
      clearTimeout(idle)
      box.removeEventListener('wheel', wheel)
      for (const type of touches)
        box.removeEventListener(type, touch as EventListener)
    }
  }, [box])

  const pages = loaded?.document.numPages ?? 0
  return (
    <div
      ref={frame}
      className={cn('mc-pdf-reader', className)}
      aria-busy={!loaded && !error}
    >
      {error ? (
        <Failed onRetry={retry} />
      ) : (
        <>
          {loaded && (
            <Toolbar
              page={shown}
              pages={pages}
              zoom={zoom}
              onPage={go}
              onZoom={zoomTo}
              query={query}
              onQuery={setQuery}
              onStep={step}
              count={count}
            />
          )}
          <div
            ref={setBox}
            className="mc-pdf-scroll"
            role="region"
            aria-label="Document"
            tabIndex={0}
            onScroll={scrolled}
          >
            {box && base && scale > 0 && fetch && (
              <div
                ref={sheet}
                className="mc-pdf-pages"
                style={{ padding: gap, gap }}
              >
                <ReaderRoving.Provider value={roving}>
                  {Array.from({ length: pages }, (_, i) => (
                    <Slot
                      key={i}
                      page={i + 1}
                      fetched={fetched[i + 1]}
                      base={base}
                      scale={scale}
                      fetch={fetch}
                      root={box}
                      name={pageName(i + 1, loaded!.labels?.[i])}
                      marks={drawn ?? []}
                      current={current}
                      findings={findings.get(i + 1)}
                      found={matched?.anchor}
                      onMarkActivate={onMarkActivate}
                      onPageClick={onPageClick}
                      onError={failOpen}
                    />
                  ))}
                </ReaderRoving.Provider>
              </div>
            )}
          </div>
          <div className="mc-pdf-said" aria-live="polite">
            {said}
          </div>
        </>
      )}
    </div>
  )
}

/** A move onto a page not yet fetched, from the mark focused at the time. */
type Seek = { goal: Goal; last: boolean; from: Element | null }

function useRoving(
  marks: PdfMark[] | undefined,
  fetched: Record<number, PDFPageProxy>,
  current: string | undefined,
  box: Element | null,
  go: (page: number, mark?: string) => Goal | undefined,
  waiting: (goal: Goal) => boolean,
): Roving {
  const [focused, setFocused] = useState<string>()
  const [seek, setSeek] = useState<Seek>()
  const order = useMemo(
    () => readingOrder(marks ?? [], fetched),
    [marks, fetched],
  )
  const stop = [focused, current]
    .map((id) => order.find((mark) => mark.id === id))
    .concat(order)
    .find((mark) => mark && fetched[mark.page])
  const markOn = (page: number, id: string) => {
    const slot = box!.querySelectorAll('.mc-pdf-slot')[page - 1]!
    return slot.querySelector<SVGGElement>(`[data-mark="${CSS.escape(id)}"]`)!
  }
  // The reader shows a mark a key focuses: WebKit reveals one a task later,
  // and not at all if a script scrolls first, as restoring the place does
  // when a page lands. Chromium and Firefox reveal it at once, and follow()
  // takes that as the person's scroll.
  const reveal = (mark: SVGElement, page: number) => {
    if (!shown(mark, box!)) go(page, mark.dataset.mark)
  }

  useLayoutEffect(() => {
    if (!seek || !fetched[seek.goal.page]) return
    setSeek(undefined)
    const here = order.filter(({ page }) => page === seek.goal.page)
    const to = seek.last ? here.at(-1) : here[0]
    if (!to || !waiting(seek.goal) || document.activeElement !== seek.from)
      return
    if (to.id !== seek.goal.mark) go(to.page, to.id)
    markOn(to.page, to.id).focus({ preventScroll: true })
  }, [seek, order])

  return {
    isStop: (id, page) => id === stop?.id && page === stop.page,
    // Focus from outside the marks, as by Tab, is revealed; a move reveals
    // its own, and focus from nowhere, as on coming back to the window,
    // keeps the place.
    focused: (mark, page, from) => {
      setFocused(mark.dataset.mark)
      if (from && !from.matches('.mc-pdf-mark')) reveal(mark, page)
    },
    move: (from, key) => {
      const to = step(
        key,
        order.findIndex(({ id }) => id === from),
        order.length,
      )
      if (to === undefined) return false
      const { id, page } = order[to]!
      if (fetched[page]) {
        const mark = markOn(page, id)
        mark.focus()
        reveal(mark, page)
      } else {
        const goal = go(page, id)
        const last = order[to - 1]?.page === page
        if (goal) setSeek({ goal, last, from: document.activeElement })
      }
      return true
    },
  }
}

/** Whether `element` shows in `box`: all of it, or on an axis it is longer
 *  than the box on, some of it. */
function shown(element: Element, box: Element) {
  const at = element.getBoundingClientRect()
  const view = box.getBoundingClientRect()
  const along = (low: number, high: number, from: number, to: number) =>
    high - low > to - from ? high > from && low < to : low >= from && high <= to
  return (
    along(at.top, at.bottom, view.top, view.bottom) &&
    along(at.left, at.right, view.left, view.right)
  )
}

/** Scrolls each scroller holding `box`, and the window, vertically by the
 *  least that shows mark `id` whole inside its scroll padding, while any of
 *  `box` shows in the window, and says whether any scrolled. `wrote` holds
 *  each scroller's `scrollTop` as it left it: as first seen, then as scrolled. */
function uncover(box: Element, id: string, wrote: Map<Element, number>) {
  const ring = ringOf(box, id)
  if (!ring) return false
  const height = document.documentElement.clientHeight
  const frame = box.getBoundingClientRect()
  if (frame.bottom <= 0 || frame.top >= height) return false
  let moved = false
  for (let at = box.parentElement; at; at = at.parentElement) {
    const style = getComputedStyle(at)
    const root = at === document.scrollingElement
    if (!root && !/auto|scroll/.test(style.overflowY)) continue
    if (!wrote.has(at)) wrote.set(at, at.scrollTop)
    const { top, bottom } = ring.getBoundingClientRect()
    const from = root ? 0 : at.getBoundingClientRect().top + at.clientTop
    const to = root ? height : from + at.clientHeight
    const low = from + (parseFloat(style.scrollPaddingTop) || 0)
    const high = to - (parseFloat(style.scrollPaddingBottom) || 0)
    const want =
      top < low
        ? top - low
        : bottom > high
          ? Math.min(bottom - high, top - low)
          : 0
    // A scroll may land on a fraction, so the want is rounded outward.
    const whole = want > 0 ? Math.ceil(want) : Math.floor(want)
    const by = Math.max(
      -at.scrollTop,
      Math.min(whole, at.scrollHeight - at.clientHeight - at.scrollTop),
    )
    if (!by) continue
    // At once, so the next scroller out measures where this one put it.
    at.scrollBy({ top: by, behavior: 'instant' })
    wrote.set(at, at.scrollTop)
    moved = true
  }
  return moved
}

/** The ring of mark `id`, which bounds the mark and its focus ring. */
const ringOf = (box: Element, id: string) =>
  box.querySelector(`[data-mark="${CSS.escape(id)}"] > .mc-pdf-ring`)

/** Uncovers mark `id`, then again each time it comes to rest, until it
 *  rests where it shows or `settling` ms pass: a host's own scroll, or a
 *  layout still moving, can carry it out of the window after it was shown.
 *  Rest is `resting` still frames over at least `lasting` ms, so a throttled
 *  page's late layout is not taken for it. A person's wheel, touch, press or
 *  key, and any scroll of a scroller the watch scrolled that it did not make
 *  itself, such as a dragged scrollbar, leave the window to them. Returns
 *  what ends the watch. */
function settle(box: Element, id: string) {
  const wrote = new Map<Element, number>()
  uncover(box, id, wrote)
  // A host's smooth scroll may first move a frame after it is asked for.
  const resting = 5
  const lasting = 100
  const settling = 2000
  const start = performance.now()
  const inputs = ['wheel', 'touchstart', 'pointerdown', 'keydown']
  let last: number | undefined
  let still = 0
  let since = start
  let frame = 0
  const end = () => {
    cancelAnimationFrame(frame)
    for (const type of inputs) removeEventListener(type, end, true)
    removeEventListener('scroll', scrolled, true)
  }
  const scrolled = () => {
    for (const [at, top] of wrote) if (at.scrollTop !== top) return end()
  }
  const look = () => {
    const now = performance.now()
    const at = ringOf(box, id)?.getBoundingClientRect().top
    if (at === undefined || now - start > settling) return end()
    if (at === last) still++
    else {
      still = 0
      since = now
    }
    last = at
    if (still >= resting && now - since >= lasting && !uncover(box, id, wrote))
      return end()
    frame = requestAnimationFrame(look)
  }
  for (const type of inputs) addEventListener(type, end, true)
  addEventListener('scroll', scrolled, true)
  frame = requestAnimationFrame(look)
  return end
}

/** Where the view goes for `goal`: a mark's or a match's centre to the
 *  view's, once its page is fetched, else the page's top to the view's top. */
function aim(
  box: Element,
  { page: n, mark: id, anchor }: Goal,
  scale: number,
  marks: PdfMark[],
  page?: PDFPageProxy,
): Place {
  anchor ??= marks.find((mark) => mark.id === id)?.anchor
  if (!anchor || !page) return { page: n, x: 0, y: 0, at: 0, scale }
  const viewport = page.getViewport({ scale })
  const points = quadsOn(anchor, n).flatMap((quad) => toView(viewport, quad))
  const middle = (values: number[]) =>
    (Math.min(...values) + Math.max(...values)) / 2
  return {
    page: n,
    x: middle(points.map(([x]) => x)),
    y: middle(points.map(([, y]) => y)) - box.clientHeight / 2,
    at: box.clientWidth / 2,
    scale,
  }
}

/** One page: a placeholder at page 1's size until it nears the view, then the
 *  page itself. */
function Slot({
  page,
  fetched,
  base,
  scale,
  fetch,
  root,
  findings,
  found,
  ...shown
}: Omit<ComponentProps<typeof PageView>, 'view' | 'role' | 'root'> & {
  page: number
  fetched?: PDFPageProxy
  base: PageViewport
  scale: number
  fetch: (page: number) => void
  root: Element
  /** Find's matches on this page, and the current one. */
  findings?: PdfAnchor[]
  found?: PdfAnchor
}) {
  const slot = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!fetched)
      return watch(slot.current!, (near) => near && fetch(page), root)
  }, [fetched, fetch, root, page])
  const view = useMemo(() => {
    if (!fetched) return
    const viewport = fetched.getViewport({ scale })
    return {
      page: fetched,
      viewport,
      width: viewport.width,
      height: viewport.height,
    }
  }, [fetched, scale])
  const size = view ?? {
    width: base.width * scale,
    height: base.height * scale,
  }
  return (
    <div
      ref={slot}
      className="mc-pdf-slot"
      style={{ width: size.width, height: size.height }}
    >
      {view && <PageView view={view} role="region" root={root} {...shown} />}
      {view && findings && (
        <Matches
          page={page}
          matches={findings}
          current={found}
          viewport={view.viewport}
        />
      )}
    </div>
  )
}

/** Whether a key goes to what handles it itself: a field the person types
 *  in, or a mark, whose arrows move between marks. React hears it after the
 *  view does, so its handling has not yet prevented the scroll. */
const owned = ({ target }: Event) =>
  target instanceof Element &&
  ((target instanceof HTMLElement && target.isContentEditable) ||
    target.closest('input, textarea, select, .mc-pdf-mark') !== null)

/** How far a key scrolls `box` by default, or nothing for a key that does
 *  not scroll it. */
function keyScroll(
  { key, shiftKey, altKey, ctrlKey, metaKey }: KeyboardEvent,
  box: Element,
): Offset | undefined {
  if (altKey || ctrlKey || metaKey) return
  const line = 40
  const page = box.clientHeight * 0.875
  const end = box.scrollHeight
  const by: Record<string, Offset> = {
    ArrowDown: { left: 0, top: line },
    ArrowUp: { left: 0, top: -line },
    ArrowRight: { left: line, top: 0 },
    ArrowLeft: { left: -line, top: 0 },
    PageDown: { left: 0, top: page },
    PageUp: { left: 0, top: -page },
    ' ': { left: 0, top: shiftKey ? -page : page },
    End: { left: 0, top: end },
    Home: { left: 0, top: -end },
  }
  return by[key]
}
