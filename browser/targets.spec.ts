import { expect, test } from './shared'
import { whole } from './rules/motion'

/** Every default-size control is a target at least 44px tall, the size a
 *  thumb reliably hits; Button's, IconButton's, SearchInput's and
 *  KeyControl's own specs hold theirs. */
test('the form kit, a segment, a toggle pill, a Combobox option and a menu item are each at least 44px tall', async ({
  page,
  browserName,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const options = [
      { value: 'day', label: 'Day' },
      { value: 'week', label: 'Week' },
    ]
    return mount(
      h(
        'main',
        null,
        h(ui.Input, { 'aria-label': 'Name' }),
        h(ui.Select, { 'aria-label': 'Country' }, h('option', null, 'Japan')),
        h(ui.Textarea, { 'aria-label': 'Notes', rows: 1 }),
        h(ui.Choice, {
          look: 'segments',
          label: 'Span',
          name: 'span',
          options,
          defaultValue: 'week',
        }),
        h(ui.Choice, { look: 'pills', label: 'Only show', options }),
        h(ui.Combobox<{ id: string }>, {
          'aria-label': 'Topic',
          items: [{ id: 'Dosing' }, { id: 'Warfarin' }],
          itemKey: (t) => t.id,
          itemLabel: (t) => t.id,
        }),
        h(ui.Menu, {
          trigger: 'Actions',
          items: [
            { id: 'rename', label: 'Rename' },
            { id: 'delete', label: 'Delete', danger: true },
          ],
        }),
      ),
    )
  })
  const heights = (selector: string) =>
    page
      .locator(selector)
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))
  // Desktop WebKit draws a select natively, at its text's height alone.
  const kit =
    browserName === 'webkit' ? '.mc-control:not(select)' : '.mc-control'
  for (const selector of [kit, '.mc-segment', '.mc-pill']) {
    const got = await heights(selector)
    expect(got.length, selector).toBeGreaterThan(0)
    for (const height of got)
      expect(height, selector).toBeGreaterThanOrEqual(44)
  }
  await page.getByRole('combobox', { name: 'Topic' }).focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('option')).toHaveCount(2)
  await whole(page.locator('.mc-combobox-panel'))
  for (const height of await heights('.mc-combobox-option'))
    expect(height).toBeGreaterThanOrEqual(44)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Actions' }).click()
  await expect(page.getByRole('menuitem')).toHaveCount(2)
  await whole(page.locator('.mc-popover', { has: page.getByRole('menu') }))
  for (const height of await heights('.mc-menu-item'))
    expect(height).toBeGreaterThanOrEqual(44)
})
