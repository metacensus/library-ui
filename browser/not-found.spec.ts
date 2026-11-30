import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    document.body.style.background = 'var(--mc-ground)'
    document.body.style.color = 'var(--mc-ink)'
    mount(
      h(
        'main',
        null,
        h(ui.NotFound, {
          homeHref: '/home',
          actions: h(
            ui.Button,
            { variant: 'secondary', href: '/search' },
            'Search',
          ),
        }),
      ),
    )
  })
  // React commits after `mount` returns.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('axe reports no violations in light or dark', async ({ page }) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    expect(
      (await new AxeBuilder({ page }).analyze()).violations,
      scheme,
    ).toEqual([])
  }
})

test('the title is the page’s heading, and the home link goes to homeHref', async ({
  page,
}) => {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Page not found',
  )
  await expect(
    page.getByRole('link', { name: 'Go to the home page' }),
  ).toHaveAttribute('href', '/home')
})

test('Tab reaches the home link, then the extra action', async ({
  page,
  browserName,
}) => {
  // WebKit tabs past links without Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.keyboard.press(tab)
  await expect(
    page.getByRole('link', { name: 'Go to the home page' }),
  ).toBeFocused()
  await page.keyboard.press(tab)
  await expect(page.getByRole('link', { name: 'Search' })).toBeFocused()
})
