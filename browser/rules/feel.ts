import type { Page } from '@playwright/test'

/** What the walk leaves alone: each entry a selector, matching the element and
 *  what it holds, with the reason it is out of the rule's reach. */
export const exempt: readonly { selector: string; reason: string }[] = [
  {
    selector: '[data-before]',
    reason:
      'the before half of a feel page shows the behaviour a change replaces',
  },
]

/** The elements that scroll yet would pass a scroll on to what lies beneath:
 *  a scroller, whose computed `overflow-x` or `overflow-y` is `auto` or
 *  `scroll`, with `overscroll-behavior` `auto` on both axes, or on an axis
 *  that overflows now. The root and `body` hand the page's own scroll on, and
 *  a `details`' `::details-content` is read as a pseudo-element; its overflow
 *  cannot be measured, so it offends on both axes alone. Each offender is
 *  named by its tag, id and classes. */
export const uncontainedScrollers = (page: Page): Promise<string[]> =>
  page.evaluate(
    (skip) => {
      const name = (el: Element) =>
        el.localName +
        (el.id ? `#${el.id}` : '') +
        [...el.classList].map((c) => `.${c}`).join('')
      const scrolls = (value: string) => value === 'auto' || value === 'scroll'
      const out: string[] = []
      for (const el of document.querySelectorAll('*')) {
        if (el === document.documentElement || el === document.body) continue
        if (el.closest(skip)) continue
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
    },
    exempt.map(({ selector }) => selector).join(', '),
  )
