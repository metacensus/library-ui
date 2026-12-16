import { expect, type Locator, type Page } from '@playwright/test'

/** Waits for a panel's fade, which axe would read as low contrast. */
export const settled = (page: Page) =>
  page.waitForFunction(() => document.getAnimations().length === 0)

/** A hover preview is on the Popover's surface: at least 320px wide, fading
 *  in over 120ms, or not at all under reduced motion. */
export async function expectSurface(panel: Locator, fades: boolean) {
  await expect(panel).toBeVisible()
  const { width } = (await panel.boundingBox())!
  expect(width).toBeGreaterThanOrEqual(319.5)
  expect(width).toBeLessThanOrEqual(480.5)
  const [property, duration] = await panel.evaluate((el) => {
    const s = getComputedStyle(el)
    return [s.transitionProperty, s.transitionDuration]
  })
  if (fades) expect([property, duration]).toEqual(['opacity', '0.12s'])
  else expect(duration).toBe('0s')
}
