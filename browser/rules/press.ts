import type { Page } from '@playwright/test'

/** Resolves once no control on the page is still scaled by a press, so a box
 *  measured after a click is the control's own. */
export const settled = (page: Page) =>
  page.waitForFunction(() =>
    [...document.querySelectorAll('*')].every(
      (el) => getComputedStyle(el).scale === 'none',
    ),
  )
