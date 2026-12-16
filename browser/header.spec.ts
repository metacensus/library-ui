import { expect, test } from '@playwright/test'

/** A signed-in app's bar: its links behind the Menu, an account Menu whose label is the person's name. */
const mountApp = (page: import('@playwright/test').Page, name: string) =>
  page.evaluate((name) => {
    const { ui, h, mount } = window.harness
    return mount(
      h(ui.Header, {
        nav: h(ui.Nav, {
          links: [
            { href: '/dashboard', label: 'Dashboard' },
            { href: '/topics', label: 'Topics' },
          ],
        }),
        actions: h(ui.Menu, {
          trigger: name,
          align: 'end',
          items: [{ id: 'log-out', label: 'Log out' }],
        }),
      }),
    )
  }, name)

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/')
})

for (const name of [
  'Walk Tester',
  'Maximiliana Featherstonehaugh-Ollivander',
]) {
  test(`at 375 px the bar keeps one row with the account “${name}”`, async ({
    page,
  }) => {
    await mountApp(page, name)
    const header = page.locator('header')
    const menu = header.locator('.mc-nav-menu')
    const account = header.getByRole('button', { name })
    const [m, a] = [await menu.boundingBox(), await account.boundingBox()]
    expect(
      Math.abs(m!.y + m!.height / 2 - (a!.y + a!.height / 2)),
    ).toBeLessThan(2)
    expect(a!.x + a!.width).toBeLessThanOrEqual(375)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(375)
  })
}
