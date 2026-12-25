import { expect, test, type Locator, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

/** Whether the topmost thing at the centre of `el` is `el` or inside it. An
 *  open modal popover makes the body's other portals inert, a tooltip's among
 *  them, which a hit test skips, so `el` is made hittable first. */
const onTop = (el: Locator) =>
  el.evaluate((node) => {
    node.closest('[inert]')?.removeAttribute('inert')
    ;(node as HTMLElement).style.pointerEvents = 'auto'
    const box = node.getBoundingClientRect()
    const hit = document.elementFromPoint(
      box.x + box.width / 2,
      box.y + box.height / 2,
    )
    return node.contains(hit)
  })

/** A Popover over a mark, holding an IconButton, opened from inside whatever
 *  `wrap` makes of it. */
const mount = (page: Page, wrap: 'page' | 'dialog' | 'drawer') =>
  page.evaluate((wrap) => {
    const { ui, h, mount } = window.harness
    const content = [
      h(ui.Popover, {
        key: 'p',
        trigger: 'About',
        className: 'probe',
        children: h(ui.IconButton, {
          icon: h(ui.SlidersIcon),
          label: 'Adjust',
        }),
      }),
      h(ui.Menu, {
        key: 'm',
        trigger: 'Actions',
        items: [{ id: 'a', label: 'Archive' }],
      }),
      h(ui.IconButton, {
        key: 'i',
        icon: h(ui.SlidersIcon),
        label: 'Settings',
      }),
    ]
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Page'),
        wrap === 'page'
          ? content
          : h(
              ui.Dialog,
              {
                side: wrap === 'dialog' ? undefined : 'end',
                open: true,
                title: 'Layer',
                onClose: () => {},
              } as never,
              content,
            ),
      ),
    )
  }, wrap)

const panel = (page: Page) => page.locator('.mc-popover')
const tooltip = (page: Page) => page.locator('.mc-tooltip')

test('the roles rise from the page through drawer, popover and focus mode to the tooltip, and the page’s own bars sit below the drawer', async ({
  page,
}) => {
  const [order, bars] = await page.evaluate(() => {
    const read = (name: string) =>
      Number(
        getComputedStyle(document.documentElement).getPropertyValue(
          `--mc-layer-${name}`,
        ),
      )
    const probe = (cls: string) => {
      const el = document.body.appendChild(document.createElement('div'))
      el.className = cls
      const z = Number(getComputedStyle(el).zIndex)
      el.remove()
      return z
    }
    return [
      ['page', 'drawer', 'popover', 'focus', 'tooltip'].map(read),
      ['mc-main-bar', 'mc-section-bar', 'mc-sticky-bar', 'mc-float'].map(probe),
    ]
  })
  expect(order).toEqual([...order!].sort((a, b) => a - b))
  expect(new Set(order).size).toBe(5)
  for (const z of bars!) expect(z).toBeLessThan(order![1]!)
})

for (const motion of ['no-preference', 'reduce'] as const)
  test(`a popover paints over an open drawer, and a tooltip over a popover, with ${motion} motion`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: motion })
    await mount(page, 'drawer')
    await page.getByRole('button', { name: 'About' }).click()
    await expect(panel(page)).toBeVisible()
    expect(await onTop(panel(page))).toBe(true)
    await page.getByRole('button', { name: 'Adjust' }).focus()
    await expect(tooltip(page)).toHaveText('Adjust')
    expect(await onTop(tooltip(page))).toBe(true)
  })

test('a popover opened inside a Dialog paints inside it, with a tooltip above both', async ({
  page,
}) => {
  await mount(page, 'dialog')
  await page.getByRole('button', { name: 'About' }).click()
  await expect(page.locator('dialog .mc-popover')).toBeVisible()
  expect(await onTop(panel(page))).toBe(true)
  await page.getByRole('button', { name: 'Adjust' }).focus()
  await expect(page.locator('dialog .mc-tooltip')).toHaveText('Adjust')
  expect(await onTop(tooltip(page))).toBe(true)
})

test('a tooltip on a control in a Dialog paints over the Dialog', async ({
  page,
}) => {
  await mount(page, 'dialog')
  await page.getByRole('button', { name: 'Settings' }).focus()
  await expect(page.locator('dialog .mc-tooltip')).toHaveText('Settings')
  expect(await onTop(tooltip(page))).toBe(true)
})

test('a preview on a trigger in a Dialog paints over the Dialog', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(
          ui.Dialog,
          { open: true, title: 'Layer', onClose: () => {} } as never,
          h(ui.Preview, {
            details: h('p', null, 'Details'),
            children: h('button', { type: 'button' }, 'Trigger'),
          }),
        ),
      ),
    )
  })
  await page.getByRole('button', { name: 'Trigger' }).focus()
  await expect(page.locator('dialog .mc-preview')).toBeVisible()
  expect(await onTop(page.locator('.mc-preview'))).toBe(true)
})

test('a popover opened from an opener in a Dialog paints over the Dialog', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(
          ui.Dialog,
          { open: true, title: 'Layer', onClose: () => {} } as never,
          h(ui.Popover, {
            opener: h('button', { type: 'button' }, 'Year'),
            label: 'Year',
            children: h('p', null, 'Details'),
          }),
        ),
      ),
    )
  })
  await page.getByRole('button', { name: 'Year' }).click()
  await expect(panel(page)).toBeVisible()
  expect(await onTop(panel(page))).toBe(true)
})

/** Tabs in an open Dialog, the first tab previewing; the Dialog's `onClose`
 *  logged to `window.calls`. */
const mountTabs = (page: Page) =>
  page.evaluate(() => {
    const { ui, h, mount } = window.harness
    window.calls = []
    return mount(
      h(
        'main',
        null,
        h(
          ui.Dialog,
          {
            open: true,
            title: 'Layer',
            onClose: () => window.calls.push(['close']),
          } as never,
          h(ui.Tabs, {
            label: 'Views',
            panels: [
              {
                value: 'one',
                label: 'One',
                panel: 'First',
                preview: 'Details',
              },
              { value: 'two', label: 'Two', panel: 'Second' },
            ],
          }),
        ),
      ),
    )
  })

test('a tab’s preview in a Dialog paints over the Dialog, and the tab’s name is its own', async ({
  page,
}) => {
  await mountTabs(page)
  const tab = page.getByRole('tab', { name: 'One' })
  await expect(tab).toHaveAccessibleName('One')
  await tab.focus()
  await expect(page.locator('dialog .mc-preview')).toBeVisible()
  expect(await onTop(page.locator('.mc-preview'))).toBe(true)
  await expect(tab).toHaveAccessibleName('One')
})

test('in a Dialog, Escape on a previewing tab closes the preview first and the Dialog next', async ({
  page,
}) => {
  await mountTabs(page)
  const tab = page.getByRole('tab', { name: 'One' })
  await tab.focus()
  await expect(page.locator('.mc-preview')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.mc-preview')).toBeHidden()
  await expect(tab).toBeFocused()
  expect(await page.evaluate(() => window.calls)).toEqual([])
  await page.keyboard.press('Escape')
  expect(await page.evaluate(() => window.calls)).toEqual([['close']])
})

test('Escape closes a popover in a Dialog and leaves the Dialog open, returning focus to its trigger', async ({
  page,
}) => {
  await mount(page, 'dialog')
  const trigger = page.getByRole('button', { name: 'About' })
  await trigger.click()
  await expect(panel(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeHidden()
  await expect(page.getByRole('dialog', { name: 'Layer' })).toBeVisible()
  await expect(trigger).toBeFocused()
})

test('a menu opened inside a Dialog paints inside it, and Escape closes it and leaves the Dialog', async ({
  page,
}) => {
  await mount(page, 'dialog')
  const trigger = page.getByRole('button', { name: 'Actions' })
  await trigger.click()
  await expect(page.locator('dialog .mc-popover')).toBeVisible()
  expect(await onTop(panel(page))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeHidden()
  await expect(page.getByRole('dialog', { name: 'Layer' })).toBeVisible()
  await expect(trigger).toBeFocused()
})
