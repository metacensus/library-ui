import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

for (const family of ['purple', 'grey', 'red', 'blue'] as const)
  for (const scheme of ['light', 'dark'] as const)
    test(
      `a ${family} chip has no accessibility violations in ${scheme}`,
      { tag: '@chromium-only' },
      async ({ page }) => {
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
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual(
          [],
        )
      },
    )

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
  // A press 11px from its centre, either way on either axis, lands on it.
  const hits = await control.evaluate((el) => {
    const { x, y, width, height } = el.getBoundingClientRect()
    const [cx, cy] = [x + width / 2, y + height / 2]
    return [-11, 11].flatMap((dx) =>
      [-11, 11].map((dy) => document.elementFromPoint(cx + dx, cy + dy) === el),
    )
  })
  expect(hits).toEqual([true, true, true, true])
})

test('a remove control shows its name as a Tooltip on focus and on hover, and is described by nothing', async ({
  page,
}) => {
  await mountRemovable(page)
  const control = terms(page).getByRole('button', { name: 'Remove warfarin' })
  const tooltip = page.locator('.mc-tooltip')
  await control.focus()
  await expect(tooltip).toHaveText('Remove warfarin')
  await expect(control).toHaveAccessibleName('Remove warfarin')
  await expect(control).toHaveAccessibleDescription('')
  await control.blur()
  await expect(tooltip).toBeHidden()
  // React Aria counts a hover once the pointer has moved on the page.
  await page.mouse.move(1, 1)
  await control.hover()
  await expect(tooltip).toHaveText('Remove warfarin')
  await page.mouse.move(1, 1)
  await expect(tooltip).toBeHidden()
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
  // The only one left: focus is the consumer's, so the Chip moves it nowhere.
  await page.keyboard.press('Enter')
  await expect(terms(page).getByRole('button')).toHaveCount(0)
  expect(
    await page.evaluate(() => document.activeElement === document.body),
  ).toBe(true)
})

test('focus moves only among sibling Chips, never into a nested row', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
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
            h('div', null, h(ui.Chip, { onRemove: () => undefined }, 'nested')),
          ),
        ),
      )
    return show(['warfarin'])
  })
  await page.getByRole('button', { name: 'Remove warfarin' }).focus()
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('button', { name: 'Remove warfarin' }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Remove nested' }),
  ).not.toBeFocused()
})

test(
  'a removable chip has no accessibility violations in light and dark, with its tooltip shown',
  { tag: '@chromium-only' },
  async ({ page }) => {
    for (const scheme of ['light', 'dark'] as const) {
      await mountRemovable(page)
      await page.emulateMedia({ colorScheme: scheme })
      await expect(terms(page).getByRole('button')).toHaveCount(4)
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
      await terms(page).getByRole('button', { name: 'Remove warfarin' }).focus()
      await expect(page.locator('.mc-tooltip')).toBeVisible()
      await expect(page.locator('.mc-tooltip')).not.toHaveAttribute(
        'data-entering',
      )
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    }
  },
)

test('a Chip is a borderless pill, and a StatusChip keeps its bordered box', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(ui.Chip, { id: 'tag' }, 'Survey'),
        h(ui.StatusChip, {
          id: 'state',
          tone: 'progress',
          children: 'In review',
        }),
      ),
    )
  })
  const tag = page.locator('#tag')
  await expect(tag).toHaveCSS('border-top-style', 'none')
  const { radius, height } = await tag.evaluate((el) => ({
    radius: parseFloat(getComputedStyle(el).borderTopLeftRadius),
    height: el.getBoundingClientRect().height,
  }))
  expect(radius).toBeGreaterThanOrEqual(height / 2)
  await expect(tag).toHaveCSS('padding-left', '10px')
  await expect(page.locator('#state')).toHaveCSS('border-top-style', 'solid')
})
