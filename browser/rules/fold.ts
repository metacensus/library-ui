import { expect, type Locator, type Page } from '@playwright/test'

/** At 375px, with each link routed to `window.calls`: a click with
 *  any one modifier leaves the open fold as it was, and a plain click and
 *  Enter on a focused link each close it, with no document load. */
export async function expectFoldCloses(
  page: Page,
  nav: Locator,
  panel: Locator,
  [first, second]: [string, string],
  [firstCall, secondCall]: [string, string],
) {
  let loads = 0
  page.on('load', () => loads++)
  const open = () => nav.locator('.mc-nav-menu').click()
  await open()
  await expect(panel).toBeVisible()
  for (const modifier of ['Control', 'Meta', 'Shift', 'Alt'] as const) {
    await nav
      .getByRole('link', { name: first })
      .click({ modifiers: [modifier] })
    await expect(panel).toBeVisible()
  }
  await nav.getByRole('link', { name: first }).click()
  await expect(panel).toBeHidden()
  await open()
  await nav.getByRole('link', { name: second }).focus()
  await page.keyboard.press('Enter')
  await expect(panel).toBeHidden()
  expect(await page.evaluate(() => window.calls.slice(-2))).toEqual([
    [firstCall],
    [secondCall],
  ])
  expect(loads).toBe(0)
}

/** With `fold` closed at 1280px, narrowing to 375px draws it on no frame
 *  below 48rem: the desktop row is not held on screen as the phone panel's
 *  exit. It samples the fold every frame for half a second from the
 *  resize. */
export async function expectFoldStaysClosedNarrowing(
  page: Page,
  fold: Locator,
) {
  await page.setViewportSize({ width: 1280, height: 800 })
  const sampling = await fold.evaluateHandle(
    (el) =>
      new Promise<{ done: Promise<string[]> }>((started) => {
        const narrow = matchMedia('(width < 48rem)')
        const drawn: string[] = []
        let start = 0
        const done = new Promise<string[]>((resolve) => {
          const tick = (now: number) => {
            start ||= now
            const display = getComputedStyle(el).display
            if (narrow.matches && display !== 'none')
              drawn.push(
                `${Math.round(now - start)}ms at ${innerWidth}px: display ${display}`,
              )
            if (now - start < 500) requestAnimationFrame(tick)
            else resolve(drawn)
          }
          requestAnimationFrame(tick)
        })
        requestAnimationFrame(() => started({ done }))
      }),
  )
  await page.setViewportSize({ width: 375, height: 800 })
  expect(await sampling.evaluate((s) => s.done)).toEqual([])
}
