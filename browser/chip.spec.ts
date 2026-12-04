import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

for (const family of ['purple', 'grey', 'red', 'blue'] as const)
  for (const scheme of ['light', 'dark'] as const)
    test(`a ${family} chip has no accessibility violations in ${scheme}`, async ({
      page,
    }) => {
      await page.goto('/')
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate((family) => {
        const { ui, h, mount } = window.harness
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
        return mount(
          h(
            'main',
            null,
            h('h1', null, 'Chip'),
            h(ui.Chip, { family }, family),
          ),
        )
      }, family)
      await expect(page.getByText(family)).toBeVisible()
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    })
