import { expect, fresh, test, type Page } from './shared'

/** A signed-in app's bar: its links behind the Menu, a help link as an icon,
 *  and an account Menu whose label is the person's name. With `site`, the
 *  same account Menu in SiteHeader's actions. */
const mount = (page: Page, name: string, site = false) =>
  page.evaluate(
    ({ name, site }) => {
      const { ui, h, mount } = window.harness
      const account = h(ui.Menu, {
        trigger: name,
        align: 'end',
        items: [{ id: 'log-out', label: 'Log out' }],
      })
      return mount(
        site
          ? h(ui.SiteHeader, {
              origin: 'https://www.example.org',
              actions: account,
            })
          : h(ui.Header, {
              nav: h(ui.Nav, {
                links: [
                  { href: '/dashboard', label: 'Dashboard' },
                  { href: '/topics', label: 'Topics' },
                ],
              }),
              actions: h(
                'div',
                { style: { display: 'contents' } },
                h(ui.IconButton, {
                  icon: h(ui.QuoteIcon),
                  label: 'Help',
                  href: '/help',
                  variant: 'text',
                }),
                account,
              ),
            }),
      )
    },
    { name, site },
  )

const LONG = 'Maximiliana Featherstonehaugh-Ollivander'

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await fresh(page)
})

for (const name of ['Walk Tester', LONG]) {
  test(`at 375 px the bar keeps one row with the account “${name}”`, async ({
    page,
  }) => {
    await mount(page, name)
    // Measured in the page's own font: a fallback runs wider.
    await page.evaluate(() => document.fonts.ready)
    const header = page.locator('header')
    const home = (await header.locator('.mc-header-home').boundingBox())!
    const menu = (await header.locator('.mc-nav-menu').boundingBox())!
    const help = header.getByRole('link', { name: 'Help' })
    const account = header.getByRole('button', { name })
    const a = (await account.boundingBox())!
    expect(home.width).toBeCloseTo(28, 0)
    expect(
      Math.abs(menu.y + menu.height / 2 - (a.y + a.height / 2)),
    ).toBeLessThan(2)
    expect(a.x).toBeGreaterThanOrEqual(menu.x + menu.width)
    expect(a.x + a.width).toBeLessThanOrEqual(375)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(375)
    expect(await account.evaluate((b) => b.scrollWidth > b.clientWidth)).toBe(
      name === LONG,
    )
    // The icon link keeps its flex box, so its icon stays centred.
    const box = (await help.boundingBox())!
    const icon = (await help.locator('svg').boundingBox())!
    expect(
      Math.abs(box.x + box.width / 2 - (icon.x + icon.width / 2)),
    ).toBeLessThan(1)
  })
}

test('at 375 px SiteHeader’s long account action stays beside the lockup', async ({
  page,
}) => {
  await mount(page, LONG, true)
  const header = page.locator('header')
  const home = (await header.locator('.mc-header-home').boundingBox())!
  const menu = (await header.locator('.mc-nav-menu').boundingBox())!
  const a = (await header.getByRole('button', { name: LONG }).boundingBox())!
  expect(a.x).toBeGreaterThanOrEqual(
    Math.max(home.x + home.width, menu.x + menu.width),
  )
  expect(a.x + a.width).toBeLessThanOrEqual(375)
})

test("the home link, the first tab stop, draws the library's ring", async ({
  page,
  browserName,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(h(ui.Header, {}))
  })
  const home = page.locator('header .mc-header-home')
  // WebKit tabs to links only with Alt.
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  await expect(home).toBeFocused()
  expect(
    await home.evaluate((el) => {
      const s = getComputedStyle(el)
      return [s.outlineStyle, s.outlineWidth]
    }),
  ).toEqual(['solid', '2px'])
})

test('at 375 px a Header with the lockup alone keeps its wordmark', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(h(ui.Header, {}))
  })
  const home = page.locator('header .mc-header-home')
  const lockup = (await home.locator('svg').boundingBox())!
  const box = (await home.boundingBox())!
  expect(lockup.width).toBeGreaterThan(28)
  expect(box.width).toBeGreaterThanOrEqual(lockup.width - 0.5)
})

for (const beside of ['nav', 'actions'] as const) {
  test(`at 375 px a Header with ${beside} shows the mark alone`, async ({
    page,
  }) => {
    await page.evaluate((beside) => {
      const { ui, h, mount } = window.harness
      const content = h('a', { href: '/x' }, 'Link')
      return mount(h(ui.Header, { [beside]: content }))
    }, beside)
    const home = (await page.locator('header .mc-header-home').boundingBox())!
    expect(home.width).toBeLessThan(30)
  })
}
