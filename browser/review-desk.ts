import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'
import { landed } from './rules/motion'

import { faded } from './rules/fade'

export { sampler as baseURL } from './origins'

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

/** Fails the server's next request, as the app is open. */
export const failNext = (page: Page) =>
  page.evaluate(() =>
    sessionStorage.setItem(
      'review-desk:server',
      JSON.stringify({ latency: 0, failures: 1 }),
    ),
  )

/** The screen a route renders, by its `data-route`, which stays as it grows. */
export const screen = (page: Page, id: string) =>
  page.locator(`[data-route="${id}"]`)

export const settled = async (page: Page) => {
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await expect(
    page.getByRole('status').filter({ hasText: /^Loading/ }),
  ).toHaveCount(0)
}

/** The fake server's records, as the specs read them. */
export type Records = {
  me: string
  people: { id: string; name: string; role: string; topics?: string[] }[]
  topics: {
    id: string
    title: string
    lead: string
    stages: { stage: string }[]
  }[]
  papers: { id: string; topic: string; cite: string; file?: string }[]
  extractions: { paper: string; field: string; by: string }[]
  disagreements: { paper: string; resolved?: Record<string, unknown> }[]
  votes: { topic: string; by: string }[]
  threads: {
    topic: string
    comments: { by: string }[]
    resolved?: Record<string, unknown>
  }[]
  protocols: { topic: string; version: number; fields: string[] }[]
}

/** Opens the app so the fake server writes its records, and reads them: the
 *  specs find what they need by its state, not by an id or a count the seed
 *  could change. */
export async function records(page: Page): Promise<Records> {
  await page.goto('/app/#/topics')
  await expect(screen(page, 'topics')).toBeVisible()
  await page.waitForFunction(() =>
    Object.keys(sessionStorage).some((k) =>
      k.startsWith('review-desk:records:'),
    ),
  )
  return page.evaluate(() => {
    const name = Object.keys(sessionStorage).find((k) =>
      k.startsWith('review-desk:records:'),
    )!
    return JSON.parse(sessionStorage.getItem(name)!)
  })
}

/** The WCAG tags every axe run checks. */
export const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

/** How far the page scrolls sideways, in pixels. */
export const sideways = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )

/** Whether axe runs on `page`: in Chromium alone. A test that only runs axe is
 *  tagged `@chromium-only`; one that asserts more gates axe behind this. */
export function runsAxe(page: Page) {
  const browser = page.context().browser()
  if (!browser)
    throw new Error('runsAxe reads the engine of a launched browser')
  return browser.browserType().name() === 'chromium'
}

/** No axe violation in light and dark, where axe runs, and no sideways scroll
 *  at 375px; it leaves the page light, at the size it found it. */
export async function expectAccessible(page: Page) {
  // A panel just opened is read once it has grown in.
  await landed(page)
  const size = page.viewportSize()
  if (runsAxe(page))
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      await faded(page)
      const { violations } = await new AxeBuilder({ page })
        .withTags(wcagTags)
        .analyze()
      expect(violations, colorScheme).toEqual([])
    }
  await page.setViewportSize({ width: 375, height: 812 })
  // An open Popover takes its new place a render after the resize, so the
  // page is read until it settles.
  await expect
    .poll(() => sideways(page), 'the page scrolls sideways at 375px')
    .toBeLessThanOrEqual(0)
  await page.emulateMedia({ colorScheme: 'light' })
  if (size) await page.setViewportSize(size)
}
