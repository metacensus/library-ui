import { expect, type Locator, type Page } from '@playwright/test'

/** Waits for a panel's fade, which axe would read as low contrast. A
 *  scroll-driven animation, such as a tab bar's edge fade, never ends and is
 *  not waited for. */
export const settled = (page: Page) =>
  page.waitForFunction(() =>
    document.getAnimations().every((a) => a.timeline !== document.timeline),
  )

/** A hover preview is on the Popover's surface: at least 320px wide once
 *  grown in, growing from its trigger, or only fading under reduced motion. */
export async function expectSurface(panel: Locator, grows: boolean) {
  await expect(panel).toBeVisible()
  await expectGrows(panel, grows)
  const { width } = (await panel.boundingBox())!
  expect(width).toBeGreaterThanOrEqual(319.5)
  expect(width).toBeLessThanOrEqual(480.5)
}

/** A panel grows in from its trigger, or, with motion stopped, only fades;
 *  it resolves once the panel has landed. */
export async function expectGrows(panel: Locator, grows: boolean) {
  await expect(panel).toHaveClass(/\bmc-grow\b/)
  expect(
    await panel.evaluate((el) =>
      getComputedStyle(el).getPropertyValue('--mc-move').trim(),
    ),
  ).toBe(grows ? '1' : '0')
  await panel.evaluate((el) =>
    // eslint-disable-next-line no-restricted-syntax -- a cancelled animation has landed as much as it will
    Promise.all(el.getAnimations().map((a) => a.finished.catch(() => {}))),
  )
}
