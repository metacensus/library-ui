import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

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

const TERMS = ['warfarin', 'apixaban', 'rivaroxaban', 'dabigatran']

/** Four removable Chips, which drop out of the row as they are removed. */
const mountRemovable = async (page: Page) => {
  await page.goto('/')
  await page.evaluate((terms) => {
    const { ui, h, mount } = window.harness
    document.body.style.background = 'var(--mc-ground)'
    document.body.style.color = 'var(--mc-ink)'
    const show = (kept: string[]): Promise<void> =>
      mount(
        h(
          'main',
          null,
          h('h1', null, 'Chip'),
          h(
            'div',
            { role: 'group', 'aria-label': 'Terms' },
            kept.map((term) =>
              h(
                ui.Chip,
                {
                  key: term,
                  onRemove: () => void show(kept.filter((t) => t !== term)),
                },
                term,
              ),
            ),
          ),
          h('input', { 'aria-label': 'Add a term' }),
        ),
      )
    return show(terms)
  }, TERMS)
}
const terms = (page: Page) => page.getByRole('group', { name: 'Terms' })

test('a Chip draws a remove control only given onRemove', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(h('main', null, h(ui.Chip, null, 'plain')))
  })
  await expect(page.getByText('plain')).toBeVisible()
  await expect(page.getByRole('button')).toHaveCount(0)
})

test('a remove control is named by its verb and the Chip’s text, and is 24px or more', async ({
  page,
}) => {
  await mountRemovable(page)
  const control = terms(page).getByRole('button', { name: 'Remove warfarin' })
  await expect(control).toBeVisible()
  const target = await control.evaluate((el) => {
    const box = getComputedStyle(el, '::before')
    return [parseFloat(box.width), parseFloat(box.height)]
  })
  expect(target[0]).toBeGreaterThanOrEqual(24)
  expect(target[1]).toBeGreaterThanOrEqual(24)
})

test('keyboard removal moves focus to the next Chip, else the previous one', async ({
  page,
}) => {
  await mountRemovable(page)
  const remove = (term: string) =>
    terms(page).getByRole('button', { name: `Remove ${term}` })
  // The first: focus goes to the next.
  await remove('warfarin').focus()
  await page.keyboard.press('Enter')
  await expect(remove('warfarin')).toHaveCount(0)
  await expect(remove('apixaban')).toBeFocused()
  // A middle one, by Space.
  await remove('apixaban').focus()
  await remove('rivaroxaban').focus()
  await page.keyboard.press('Space')
  await expect(remove('rivaroxaban')).toHaveCount(0)
  await expect(remove('dabigatran')).toBeFocused()
  // The last: focus goes to the previous.
  await page.keyboard.press('Enter')
  await expect(remove('dabigatran')).toHaveCount(0)
  await expect(remove('apixaban')).toBeFocused()
  // The only one left: focus is the consumer's, so it is not on a Chip.
  await page.keyboard.press('Enter')
  await expect(terms(page).getByRole('button')).toHaveCount(0)
})

test('a removable chip has no accessibility violations in light and dark', async ({
  page,
}) => {
  for (const scheme of ['light', 'dark'] as const) {
    await mountRemovable(page)
    await page.emulateMedia({ colorScheme: scheme })
    await expect(terms(page).getByRole('button')).toHaveCount(4)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
})
