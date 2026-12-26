import { useLayoutEffect, useState, type RefObject } from 'react'

/** The current item of a bar: a link marked current, or a chosen tab. */
const CURRENT =
  '[aria-current="page"], [aria-current="location"], [aria-selected="true"]'

/** Slides one marker under the current item of the bar `list`: it measures
 *  that item's `offsetLeft` and `offsetWidth`, in whole pixels, and writes
 *  them as `--mc-tab-indicator-x` and `--mc-tab-indicator-w` on the list,
 *  which then carries `data-indicator`. The first placement is `still`, with
 *  no transition; each later one is `live`. With no current item the marker
 *  goes, and each item's own bar is the fallback the server renders.
 *  `current` is what names the current item, so a change re-measures.
 *  Internal: Tabs, TabLinks and SectionBar draw it. */
export function useTabIndicator(
  list: RefObject<HTMLElement | null>,
  current: unknown,
) {
  useLayoutEffect(() => {
    const el = list.current
    if (!el) return
    const place = () => {
      const item = el.querySelector<HTMLElement>(CURRENT)
      if (!item || item.hidden) {
        delete el.dataset.indicator
        return
      }
      el.style.setProperty(
        '--mc-tab-indicator-x',
        `${Math.round(item.offsetLeft)}px`,
      )
      el.style.setProperty(
        '--mc-tab-indicator-w',
        String(Math.round(item.offsetWidth)),
      )
      if (!el.dataset.indicator) {
        el.dataset.indicator = 'still'
        requestAnimationFrame(() => {
          if (el.dataset.indicator) el.dataset.indicator = 'live'
        })
      }
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(el)
    for (const item of el.querySelectorAll('[data-tab-index]'))
      observer.observe(item)
    return () => observer.disconnect()
  }, [list, current])
}

/** Which of the bar's `count` items fit beside a More trigger, the current
 *  one, `current`, always among them: `null` while every item fits, and
 *  before hydration, when the bar scrolls instead. `list` holds the items,
 *  each carrying `data-tab-index`, and `more` the trigger, measured while
 *  hidden. Internal. */
export function useOverflow(
  list: RefObject<HTMLElement | null>,
  more: RefObject<HTMLElement | null>,
  count: number,
  current: number,
) {
  const [fit, setFit] = useState<number | null>(null)
  const [widths] = useState(() => new Map<number, number>())
  useLayoutEffect(() => {
    const el = list.current
    if (!el) return
    const measure = () => {
      const items = [...el.querySelectorAll<HTMLElement>('[data-tab-index]')]
      for (const item of items)
        if (!item.hidden)
          widths.set(Number(item.dataset.tabIndex), item.offsetWidth)
      const style = getComputedStyle(el)
      const gap =
        parseFloat(getComputedStyle(items[0]?.parentElement ?? el).columnGap) ||
        0
      const room =
        el.clientWidth -
        (parseFloat(style.paddingInlineStart) || 0) -
        (parseFloat(style.paddingInlineEnd) || 0)
      const width = (i: number) => widths.get(i) ?? 0
      let all = 0
      for (let i = 0; i < count; i++) all += width(i) + (i ? gap : 0)
      if (all <= room + 1) return setFit(null)
      const trigger = (more.current?.offsetWidth ?? 0) + gap
      let used = trigger
      let n = 0
      while (n < count && used + width(n) + (n ? gap : 0) <= room) {
        used += width(n) + (n ? gap : 0)
        n++
      }
      setFit(Math.max(1, n))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [list, more, count, widths])
  if (fit === null) return null
  // The current item takes the last slot when it would overflow.
  const shown = new Set<number>()
  for (let i = 0; i < fit; i++) shown.add(i)
  if (current >= fit) {
    shown.delete(fit - 1)
    shown.add(current)
  }
  return shown
}
