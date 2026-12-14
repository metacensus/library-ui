// The reader's place, kept as a point on a page rather than a scroll offset, so
// it holds while pages above it change size.

/** The view's top `y` CSS px below page `page`'s top, and its point `at` px from
 *  the left `x` px right of that page's left, measured at `scale`. */
export type Place = {
  page: number
  x: number
  y: number
  at: number
  scale: number
}

const pages = (box: Element) => box.firstElementChild!.children

/** A page's top left in the box's scrolled content. */
function corner(box: Element, page: number) {
  const view = box.getBoundingClientRect()
  const { top, left } = pages(box)[page - 1]!.getBoundingClientRect()
  return {
    top: top - view.top - box.clientTop + box.scrollTop,
    left: left - view.left - box.clientLeft + box.scrollLeft,
  }
}

/** The 1-based page `y` px below the view's top: the last that starts above it. */
export function pageAt(box: Element, y: number): number {
  const at = box.scrollTop + y
  let [low, high] = [1, pages(box).length]
  while (low < high) {
    const mid = (low + high + 1) >> 1
    if (corner(box, mid).top <= at) low = mid
    else high = mid - 1
  }
  return low
}

export function placeOf(
  box: Element,
  scale: number,
  at = box.clientWidth / 2,
): Place {
  const page = pageAt(box, 0)
  const { top, left } = corner(box, page)
  return {
    page,
    x: box.scrollLeft + at - left,
    y: box.scrollTop - top,
    at,
    scale,
  }
}

/** The scroll offset that shows `place`, measured at `scale` and held
 *  inside the box's scroll range. */
export function spot(box: Element, place: Place, scale: number) {
  const { top, left } = corner(box, place.page)
  const ratio = scale / place.scale
  return {
    left: clamp(
      left + place.x * ratio - place.at,
      box.scrollWidth - box.clientWidth,
    ),
    top: clamp(top + place.y * ratio, box.scrollHeight - box.clientHeight),
  }
}

export const offset = (box: Element): Offset => ({
  left: box.scrollLeft,
  top: box.scrollTop,
})

export type Offset = { left: number; top: number }

/** How far apart two scroll offsets are, on the axis they differ most on. */
export const apart = (a: Offset, b: Offset) =>
  Math.max(Math.abs(a.left - b.left), Math.abs(a.top - b.top))

// A scroll that moves nothing is skipped, since some touch browsers end a
// fling at any scroll a page makes. Says whether it scrolled.
export function restore(box: Element, place: Place, scale: number): boolean {
  const to = spot(box, place, scale)
  if (apart(offset(box), to) < 0.5) return false
  box.scrollTo(to.left, to.top)
  return true
}

const clamp = (n: number, most: number) =>
  Math.min(Math.max(0, most), Math.max(0, n))
