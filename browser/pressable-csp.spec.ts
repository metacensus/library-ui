import { expect, test } from '@playwright/test'

for (const name of ['DataTable', 'Menu', 'Tabs'] as const) {
  test(`under style-src 'self' a ${name}'s pressables keep their touch-action with no inline style`, async ({
    page,
  }) => {
    await page.route('/', async (route) => {
      const response = await route.fetch()
      const body = (await response.text()).replace(
        '<meta charset="utf-8" />',
        `$&<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self'" />`,
      )
      await route.fulfill({ response, body })
    })
    await page.goto('/')
    await page.evaluate((name) => {
      const { ui, h, mount } = window.harness
      return mount(
        {
          DataTable: h(ui.DataTable<{ id: number; name: string }>, {
            label: 'Surveys',
            rows: [{ id: 1, name: 'Wave 1' }],
            columns: [{ key: 'name', header: 'Name' }],
            rowKey: (r) => r.id,
          }),
          Menu: h(ui.Menu, {
            trigger: 'Actions',
            items: [{ id: 'rename', label: 'Rename' }],
            onAction: () => {},
          }),
          Tabs: h(ui.Tabs, {
            label: 'Views',
            panels: [
              { value: 'one', label: 'One', panel: 'First' },
              { value: 'two', label: 'Two', panel: 'Second' },
            ],
          }),
        }[name],
      )
    }, name)

    const pressable = page.locator('[data-react-aria-pressable]').first()
    await expect(pressable).toBeAttached()
    // Compared as the engine computes it: Chromium names the value `manipulation`.
    const [actual, expected] = await pressable.evaluate((el) => {
      const probe = document.body.appendChild(document.createElement('div'))
      probe.style.touchAction = 'pan-x pan-y pinch-zoom'
      return [el, probe].map((e) => getComputedStyle(e).touchAction)
    })
    expect(actual).toBe(expected)
    expect(actual).not.toBe('auto')
    expect(await page.evaluate(() => window.harness.violations)).toEqual([])
  })
}
