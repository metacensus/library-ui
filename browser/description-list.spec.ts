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

test('an empty value is seen as a dash and heard as Not given, or the label given', async ({
  page,
}) => {
  await mount(page)
  const empty = page.locator('.mc-dl dd.mc-dl-empty')
  await expect(empty.locator('[aria-hidden="true"]')).toHaveText('—')
  await expect(empty.locator('.mc-visually-hidden')).toHaveText('Not given')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(ui.DescriptionList, {
        items: [{ label: 'Funding', value: '' }],
        emptyLabel: 'None yet',
      }),
    )
  })
  await expect(empty.locator('.mc-visually-hidden')).toHaveText('None yet')
})

test('a label sits a label’s line above its value, nearer than the next pair', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await mount(page)
  const [label, value, next] = await page
    .locator('.mc-dl > div')
    .first()
    .evaluate((group) => {
      const [dt, dd] = [...group.children].map((el) =>
        el.getBoundingClientRect(),
      )
      return [dt!, dd!, group.nextElementSibling!.getBoundingClientRect()].map(
        (r) => ({ top: r.top, bottom: r.bottom }),
      )
    })
  const line = await page
    .locator('.mc-dl dt')
    .first()
    .evaluate((el) => parseFloat(getComputedStyle(el).lineHeight))
  expect(value!.top - label!.bottom).toBeCloseTo(line, 0)
  expect(next!.top - value!.bottom).toBeGreaterThan(line)
})

test('rows set each label beside its value with a hairline between pairs, and stack under 24rem of their own width', async ({
  page,
}) => {
  await page.goto('/')
  const rows = (width: string) =>
    page.evaluate((width) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'div',
          { style: { width } },
          h(ui.DescriptionList, {
            layout: 'rows',
            items: [
              { label: 'Title', value: 'Wave 3' },
              { label: 'Steward', value: 'Ada' },
            ],
          }),
        ),
      )
    }, width)
  const boxes = () =>
    page
      .locator('.mc-dl-rows > div')
      .first()
      .evaluate((group) =>
        [...group.children].map((el) => {
          const r = el.getBoundingClientRect()
          return { x: r.x, y: r.y }
        }),
      )
  await rows('40rem')
  const [dt, dd] = await boxes()
  expect(dd!.x).toBeGreaterThan(dt!.x)
  expect(Math.abs(dd!.y - dt!.y)).toBeLessThan(4)
  await expect(page.locator('.mc-dl-rows > div').first()).toHaveCSS(
    'border-bottom-style',
    'solid',
  )
  await rows('20rem')
  const [top, under] = await boxes()
  expect(under!.y).toBeGreaterThan(top!.y)
  expect(under!.x).toBe(top!.x)
})
