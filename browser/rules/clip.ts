import type { Locator } from '@playwright/test'

/** Whether an element's text overflows its box, as an ellipsis cuts it. */
export const clipped = (locator: Locator) =>
  locator.evaluate(
    (el) =>
      el.scrollWidth > el.clientWidth + 1 ||
      el.scrollHeight > el.clientHeight + 1,
  )
