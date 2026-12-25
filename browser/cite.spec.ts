import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectFloats } from './rules/floats'

const mount = (page: Page) =>
  page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Cite'),
        h(ui.CiteThisPage, {
          citation: {
            title: 'A page',
            authors: ['Doe, Jane'],
            date: '2026-11-10',
            publisher: 'MetaCensus',
            url: 'https://metacensus.org/c/abc',
          },
          risHref: '/a.ris',
          bibHref: '/a.bib',
        }),
        h(ui.DisplayControls),
        h('a', { href: '#' }, 'Elsewhere'),
      ),
    )
  })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await mount(page)
})

const button = (page: Page) =>
  page.getByRole('button', { name: 'Cite this page' })

test('the surface sits at the bottom-right corner, 2.75rem round, panel closed', async ({
  page,
}) => {
  const box = (await page.locator('.mc-cite').boundingBox())!
  const view = page.viewportSize()!
  expect(box.width).toBe(44)
  expect(box.height).toBe(44)
  expect(view.width - (box.x + box.width)).toBe(16)
  expect(view.height - (box.y + box.height)).toBe(16)
  await expect(page.getByRole('link', { name: 'Download RIS' })).toBeHidden()
})

test('Tab from the button reaches the RIS link, then the BibTeX link, the panel open', async ({
  page,
  browserName,
}) => {
  // WebKit tabs to links only with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await button(page).click()
  await button(page).focus()
  for (const name of ['Download RIS', 'Download BibTeX']) {
    await page.keyboard.press(tab)
    await expect(page.getByRole('link', { name })).toBeFocused()
    await expect(page.getByRole('link', { name })).toBeVisible()
  }
})

test('the open panel sits above the button, inside a 320 px viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await button(page).click()
  await page.waitForFunction(() => document.getAnimations().length === 0)
  const panel = (await page.locator('.mc-popover').boundingBox())!
  const btn = (await button(page).boundingBox())!
  expect(panel.x).toBeGreaterThanOrEqual(0)
  expect(panel.x + panel.width).toBeLessThanOrEqual(320)
  expect(panel.y).toBeGreaterThanOrEqual(0)
  expect(panel.y + panel.height).toBeLessThanOrEqual(btn.y)
})

test(
  'the open panel has no accessibility violations in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await button(page).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    for (const scheme of ['light', 'dark'] as const) {
      await page.waitForFunction(() => document.getAnimations().length === 0)
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      expect(
        (
          await new AxeBuilder({ page })
            .disableRules([
              'landmark-one-main',
              'page-has-heading-one',
              'region',
            ])
            .analyze()
        ).violations,
      ).toEqual([])
    }
  },
)

test('the button draws its icon 24px, in the ink, hidden from a reader', async ({
  page,
}) => {
  const icon = button(page).locator('.mc-icon')
  const box = (await icon.boundingBox())!
  expect([box.width, box.height]).toEqual([24, 24])
  await expect(icon).toHaveAttribute('aria-hidden', 'true')
  const [stroke, color] = await icon.evaluate((el) => [
    getComputedStyle(el).stroke,
    getComputedStyle(el).color,
  ])
  expect(stroke).toBe(color)
})

for (const scheme of ['light', 'dark'] as const)
  test(`its surface floats on the float tokens in ${scheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await expectFloats(button(page), scheme)
    await button(page).click()
    await expectFloats(page.locator('.mc-popover'), scheme)
  })
