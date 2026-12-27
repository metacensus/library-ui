import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { baseURL, expectAccessible, runsAxe } from './review-desk'

test.describe('the element', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      return mount(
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
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  test(
    'axe reports no violations in light or dark',
    { tag: '@chromium-only' },
    async ({ page }) => {
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme })
        expect(
          (await new AxeBuilder({ page }).analyze()).violations,
          scheme,
        ).toEqual([])
      }
    },
  )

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

  test('its words and actions start at its start edge', async ({ page }) => {
    const found = page.locator('.mc-not-found')
    expect(await found.evaluate((el) => getComputedStyle(el).textAlign)).toBe(
      'start',
    )
    const start = async (name: string) =>
      (await page.getByRole('link', { name }).boundingBox())!.x
    const heading = (await page.getByRole('heading').boundingBox())!.x
    expect(await start('Go to the home page')).toBe(heading)
  })

  test('level 2 draws the title as an h2, and no h1', async ({ page }) => {
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      return mount(h('main', null, h(ui.NotFound, { level: 2 })))
    })
    await expect(
      page.getByRole('heading', { level: 2, name: 'Page not found' }),
    ).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0)
  })
})

test.describe('the catalogue page', () => {
  test.use({ baseURL })

  test('has no accessibility violations, and its headings step down in order', async ({
    page,
  }) => {
    await page.goto('/not-found/')
    // Until the router island hydrates its link is a plain anchor.
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0)
    await expectAccessible(page)
    if (runsAxe(page))
      expect(
        (await new AxeBuilder({ page }).withRules(['heading-order']).analyze())
          .violations,
      ).toEqual([])
  })
})
