import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const mount = async (page: Page, width?: string) => {
  await page.goto('/')
  await page.evaluate((width) => {
    const { ui, h, mount } = window.harness
    const items = Array.from({ length: 8 }, (_, i) => ({
      label: `Label ${i + 1}`,
      value:
        i === 2
          ? null
          : i === 7
            ? `https://example.org/${'a'.repeat(80)}`
            : `Value ${i + 1}`,
    }))
    const list = h(ui.DescriptionList, { items })
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Record'),
        width ? h('div', { style: { width } }, list) : list,
      ),
    )
  }, width)
  await expect(page.locator('.mc-dl > div')).toHaveCount(8)
}

const columns = (page: Page) =>
  page
    .locator('.mc-dl > div')
    .evaluateAll(
      (groups) =>
        new Set(groups.map((group) => group.getBoundingClientRect().x)).size,
    )

test('at 1280 px the groups lay out in three or more columns', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mount(page)
  expect(await columns(page)).toBeGreaterThanOrEqual(3)
})

test('at 320 px the groups share one column and nothing overflows', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await mount(page)
  expect(await columns(page)).toBe(1)
  const [scroll, client] = await page
    .locator('.mc-dl')
    .evaluate((dl) => [dl.scrollWidth, dl.clientWidth])
  expect(scroll).toBeLessThanOrEqual(client)
})

test('at 1280 px inside a 15rem wrapper the groups share one column', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mount(page, '15rem')
  expect(await columns(page)).toBe(1)
})

test(
  'axe finds nothing in light or dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await mount(page)
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    }
  },
)
