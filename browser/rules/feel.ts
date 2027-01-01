import type { Page } from '@playwright/test'

const before = '[data-before]'

/** Names each scroller that hands its overscroll on, as tag#id.class. A
 *  `::details-content` is named when both its axes compute `auto`, as its
 *  overflow cannot be measured. */
export const uncontainedScrollers = (page: Page): Promise<string[]> =>
  page.evaluate((before) => {
    const name = (el: Element) =>
      el.localName +
      (el.id ? `#${el.id}` : '') +
      [...el.classList].map((c) => `.${c}`).join('')
    const scrolls = (value: string) => value === 'auto' || value === 'scroll'
    const out: string[] = []
    for (const el of document.querySelectorAll('*')) {
      if (el === document.documentElement || el === document.body) continue
      if (el.closest(before)) continue
      if (el instanceof HTMLDetailsElement) {
        const c = getComputedStyle(el, '::details-content')
        if (
          (scrolls(c.overflowX) || scrolls(c.overflowY)) &&
          c.overscrollBehaviorX === 'auto' &&
          c.overscrollBehaviorY === 'auto'
        )
          out.push(`${name(el)}::details-content`)
      }
      if (!el.getClientRects().length) continue
      const c = getComputedStyle(el)
      const x = scrolls(c.overflowX)
      const y = scrolls(c.overflowY)
      if (!x && !y) continue
      const bare =
        c.overscrollBehaviorX === 'auto' && c.overscrollBehaviorY === 'auto'
      const open =
        (x &&
          c.overscrollBehaviorX === 'auto' &&
          el.scrollWidth > el.clientWidth) ||
        (y &&
          c.overscrollBehaviorY === 'auto' &&
          el.scrollHeight > el.clientHeight)
      if (bare || open) out.push(name(el))
    }
    return out
  }, before)
