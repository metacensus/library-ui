import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

/** Where the sampler serves the review desk; each review-desk spec uses it. */
export const baseURL = `http://localhost:${Number(process.env.HARNESS_PORT ?? 5919) + 2}`

/** Sets the fake server's switches once, before the app first asks it. */
export const answering = (
  page: Page,
  switches: { latency: number; failures: number },
) =>
  page.addInitScript((value) => {
    if (!sessionStorage.getItem('review-desk:server')) {
      sessionStorage.setItem('review-desk:server', value)
    }
  }, JSON.stringify(switches))

/** The screen a route renders, by its `data-route`, which stays as it grows. */
export const screen = (page: Page, id: string) =>
  page.locator(`[data-route="${id}"]`)

/** Waits until nothing on the page still loads: no busy region, and no
 *  status saying it is loading. */
export const settled = async (page: Page) => {
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await expect(
    page.getByRole('status').filter({ hasText: /^Loading/ }),
  ).toHaveCount(0)
}

/** No axe violation in light and dark, and no sideways scroll at 375px; it
 *  leaves the page light, at the size it found it. */
export async function expectAccessible(page: Page) {
  const size = page.viewportSize()
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(violations, colorScheme).toEqual([])
  }
  await page.setViewportSize({ width: 375, height: 812 })
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
    'the page scrolls sideways at 375px',
  ).toBeLessThanOrEqual(0)
  await page.emulateMedia({ colorScheme: 'light' })
  if (size) await page.setViewportSize(size)
}
