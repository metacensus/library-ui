import { expect, type Locator, type Page } from '@playwright/test'

/** Waits for a panel's fade, which axe would read as low contrast, and its
 *  growth, which a measure would read as a smaller box: React Aria marks it
 *  entering until the transition starts. */
export const settled = (page: Page) =>
  page.waitForFunction(
    () =>
      !document.querySelector('[data-entering]') &&
      document.getAnimations().length === 0,
  )

/** A hover preview is on the Popover's surface: at least 320px wide once it
 *  settles, fading in over 100ms, and growing from 0.97 as it does unless
 *  motion is reduced. */
export async function expectSurface(panel: Locator, grows: boolean) {
  await expect(panel).toBeVisible()
  const [property, duration, from] = await panel.evaluate((el) => {
    const s = getComputedStyle(el)
    return [
      s.transitionProperty,
      s.transitionDuration,
      s.getPropertyValue('--mc-popover-from').trim(),
    ]
  })
  expect([property, duration]).toEqual(['opacity, scale', '0.1s'])
  expect(from).toBe(grows ? '0.97' : '1')
  await settled(panel.page())
  const { width } = (await panel.boundingBox())!
  expect(width).toBeGreaterThanOrEqual(319.5)
  expect(width).toBeLessThanOrEqual(480.5)
}
