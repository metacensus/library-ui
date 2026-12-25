import type { Page } from '@playwright/test'

/** In Firefox, makes the page's `aria*Element(s)` getters read null, so the
 *  page and Playwright read the `aria-*` attributes instead: Firefox 159
 *  (Playwright 1.65) crashes the tab when both read an element's
 *  ariaLabelledByElements (Mozilla bug 2090055), as a locator named through
 *  `aria-labelledby` followed by `getAnimations` or `getComputedStyle`, or
 *  axe, does. It holds for the document loaded, so call it after `goto`.
 *  Remove when Playwright ships Firefox r1575 or later (1.66). */
export async function labelledByGuard(page: Page) {
  if (page.context().browser()?.browserType().name() !== 'firefox') return
  await page.evaluate(() => {
    for (const prop of Object.getOwnPropertyNames(Element.prototype))
      if (/^aria\w+Elements?$/.test(prop))
        Object.defineProperty(Element.prototype, prop, {
          configurable: true,
          get: () => null,
        })
  })
}
