import { expect, type Locator, type Page } from '@playwright/test'

/** Waits until every panel stands at full opacity and size and nothing
 *  animates: axe reads a fade as low contrast, and a measure reads a growth as
 *  a smaller box. */
export const settled = (page: Page) =>
  page.waitForFunction(
    () =>
      [...document.querySelectorAll('.mc-popover, .mc-dialog[open]')].every(
        (el) => {
          const s = getComputedStyle(el)
          return s.opacity === '1' && ['none', '1'].includes(s.scale)
        },
      ) && document.getAnimations().length === 0,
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
