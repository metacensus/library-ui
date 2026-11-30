import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Mounts eight pairs, inside a wrapper of `width` when one is given. */
const mount = async (page: Page, width?: string) => {
  await page.goto('/')
  await page.evaluate((width) => {
    const { ui, h, mount } = window.harness
    const items = Array.from({ length: 8 }, (_, i) => ({
      label: `Label ${i + 1}`,
      value: i === 2 ? null : `Value ${i + 1}`,
    }))
    const list = h(ui.DescriptionList, { items })
    mount(
      h(
        'main',
        null,
        h('h1', null, 'Record'),
        width ? h('div', { style: { width } }, list) : list,
      ),
    )
  }, width)
}

const boxes = (page: Page) =>
  page
    .locator('.mc-dl > div')
    .evaluateAll((groups) =>
      groups.map((group) => group.getBoundingClientRect()),
    )

test('at 1280 px the first row holds three or more groups', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mount(page)
  const all = await boxes(page)
  const top = all[0]!.y
  const row = all.filter((box) => box.y === top)
  expect(new Set(row.map((box) => box.x)).size).toBeGreaterThanOrEqual(3)
})

test('at 320 px the groups share one column and nothing overflows', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await mount(page)
  expect(new Set((await boxes(page)).map((box) => box.x)).size).toBe(1)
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
  expect(new Set((await boxes(page)).map((box) => box.x)).size).toBe(1)
})

test('axe finds nothing in light or dark', async ({ page }) => {
  await mount(page)
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.evaluate(() => {
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
    })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
})
