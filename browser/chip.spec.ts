import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

for (const family of ['purple', 'grey', 'red', 'blue'] as const)
  for (const scheme of ['light', 'dark'] as const)
    test(`a ${family} chip has no accessibility violations in ${scheme}`, async ({
      page,
    }) => {
      test.fixme(
        family === 'purple' && scheme === 'dark',
        'The purple chip’s dark ink is under 4.5:1 (#160)',
      )
      await page.goto('/')
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate((family) => {
        const { ui, h, mount } = window.harness
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
        mount(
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
