import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const origin = 'https://www.metacensus.org'

// Both mounted live, as an app on another origin renders them, with its own actions.
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate((origin) => {
    const { ui, h, mount } = window.harness
    document.body.style.background = 'var(--mc-ground)'
    document.body.style.color = 'var(--mc-ink)'
    mount(
      h(
        'div',
        null,
        h(ui.SiteHeader, {
          origin,
          actions: h(ui.Button, { variant: 'secondary' }, 'Log in'),
        }),
        h('main', null, h('h1', null, 'An app')),
        h(ui.SiteFooter, { origin }),
      ),
    )
  }, origin)
})

test('every link is absolute on the origin or its own, and the app’s actions replace Join us', async ({
  page,
}) => {
  const hrefs = await page
    .locator('header a, footer a')
    .evaluateAll((links) => links.map((a) => a.getAttribute('href')))
  expect(hrefs).toContain(`${origin}/`)
  for (const href of hrefs) expect(href).toMatch(/^https:\/\//)
  const header = page.locator('header')
  await expect(header.getByRole('button', { name: 'Log in' })).toBeVisible()
  await expect(header.getByRole('link', { name: 'Join us' })).toHaveCount(0)
})

test('at 375 px the Menu opens the links', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  const links = page.locator('header .mc-nav-links')
  await expect(links).toBeHidden()
  await page.locator('.mc-nav-menu').click()
  await expect(links.getByRole('link')).toHaveText(['Why', 'Research', 'Blog'])
})

test('they have no accessibility violations in light and dark', async ({
  page,
}) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
})
