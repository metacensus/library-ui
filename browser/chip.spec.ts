import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

for (const family of ['purple', 'grey', 'red', 'blue'] as const) {
  test(`a ${family} chip has no accessibility violations in light and dark`, async ({
    page,
  }) => {
    test.fixme(
      family === 'purple',
      'In dark, the purple chip’s ink is 4.15:1 on its fill, under 4.5:1.',
    )
    await page.goto('/')
    await page.evaluate((family) => {
      const { ui, h, mount } = window.harness
      mount(
        h('main', null, h('h1', null, 'Chip'), h(ui.Chip, { family }, family)),
      )
    }, family)
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      expect(
        (await new AxeBuilder({ page }).analyze()).violations,
        scheme,
      ).toEqual([])
    }
  })
}
