import { expect, test, type Page } from '@playwright/test'

/** A Dialog over a page, open, its `onClose` logged and closing it, holding
 *  `inside`'s content; `after` sits beside it. */
const mount = (page: Page, inside: 'card' | 'menu' | 'tooltip') =>
  page.evaluate((inside) => {
    const { ui, h, mount } = window.harness
    window.calls = []
    const render = (open: boolean) => {
      const content = {
        card: h(
          ui.ContributorCard,
          { name: 'Ada Example', level: 2 },
          h('p', null, `A bio. ${'Long enough to be clamped. '.repeat(40)}`),
        ),
        menu: h(ui.Menu, {
          trigger: 'Actions',
          items: [{ id: 'a', label: 'Archive' }],
        }),
        tooltip: h(ui.IconButton, {
          icon: h(ui.SlidersIcon),
          label: 'Adjust',
        }),
      }[inside]
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Page'),
          h(
            ui.Dialog,
            {
              open,
              title: 'Layer',
              onClose: () => {
                window.calls.push(['close'])
                void render(false)
              },
            } as never,
            content,
          ),
        ),
      )
    }
    return render(true)
  }, inside)

const closes = (page: Page) => page.evaluate(() => window.calls.length)
const dialog = (page: Page) => page.locator('dialog')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

for (const reducedMotion of ['no-preference', 'reduce'] as const)
  test.describe(`with ${reducedMotion} motion`, () => {
    test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion }))

    test('Escape closes a floating bio over a Dialog, and then the Dialog', async ({
      page,
    }) => {
      await mount(page, 'card')
      const copy = page.locator('.mc-contributor-panel')
      await page
        .getByRole('link', { name: 'Ada Example' })
        .or(page.getByRole('heading', { name: 'Ada Example' }))
        .first()
        .hover({ force: true })
      await expect(copy).toHaveCount(1)
      await page.keyboard.press('Escape')
      await expect(copy).toHaveCount(0)
      await expect(dialog(page)).toBeVisible()
      expect(await closes(page)).toBe(0)
      await page.keyboard.press('Escape')
      await expect(dialog(page)).toBeHidden()
    })

    test('Escape closes an open Menu over a Dialog, and then the Dialog', async ({
      page,
    }) => {
      await mount(page, 'menu')
      await page.getByRole('button', { name: 'Actions' }).click()
      await expect(page.getByRole('menu')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('menu')).toBeHidden()
      await expect(page.getByRole('button', { name: 'Actions' })).toBeFocused()
      await expect(dialog(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(dialog(page)).toBeHidden()
    })

    test('Escape hides a tooltip over a Dialog, keeping focus, and then closes the Dialog', async ({
      page,
    }) => {
      await mount(page, 'tooltip')
      await page.getByRole('button', { name: 'Adjust' }).focus()
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Tab')
      await expect(page.locator('.mc-tooltip')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.locator('.mc-tooltip')).toBeHidden()
      await expect(page.getByRole('button', { name: 'Adjust' })).toBeFocused()
      await expect(dialog(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(dialog(page)).toBeHidden()
    })

    test('only one popover is open: a second card or a float replaces the first', async ({
      page,
    }) => {
      await page.evaluate(() => {
        const { ui, h, mount } = window.harness
        const card = (name: string) =>
          h(
            ui.ContributorCard,
            { name, level: 2 },
            h(
              'p',
              null,
              `Bio of ${name}. ${'Long enough to be clamped. '.repeat(40)}`,
            ),
          )
        return mount(
          h(
            'main',
            null,
            h('h1', null, 'Page'),
            h(
              'div',
              { style: { display: 'flex', gap: '16px' } },
              card('Ada Example'),
              card('Bea Example'),
            ),
            h(ui.DisplayControls),
          ),
        )
      })
      const copies = page.locator('.mc-contributor-panel')
      await page
        .getByRole('heading', { name: 'Ada Example' })
        .hover({ force: true })
      await expect(copies).toHaveCount(1)
      // Ada keeps focus-less hover until the pointer moves on.
      await page
        .getByRole('heading', { name: 'Bea Example' })
        .hover({ force: true })
      await expect(copies).toHaveCount(1)
      await expect(copies).toContainText('Bio of Bea Example.')

      await page.mouse.move(0, 0)
      await page.getByRole('button', { name: 'Display' }).click()
      await expect(page.locator('.mc-display .mc-float-panel')).toBeVisible()
      await page
        .getByRole('heading', { name: 'Ada Example' })
        .hover({ force: true })
      await expect(copies).toHaveCount(1)
      await expect(
        page.getByRole('button', { name: 'Display' }),
      ).toHaveAttribute('aria-expanded', 'false')
    })

    test('a Popover over a Dialog closes alone on Escape', async ({ page }) => {
      await page.evaluate(() => {
        const { ui, h, mount } = window.harness
        return mount(
          h(
            'main',
            null,
            h('h1', null, 'Page'),
            h(
              ui.Dialog,
              { open: true, title: 'Layer', onClose: () => {} } as never,
              h(ui.Popover, { trigger: 'About', children: h('p', null, 'Hi') }),
            ),
          ),
        )
      })
      await page.getByRole('button', { name: 'About' }).click()
      await expect(page.locator('.mc-popover')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.locator('.mc-popover')).toBeHidden()
      await expect(page.getByRole('button', { name: 'About' })).toBeFocused()
      await expect(dialog(page)).toBeVisible()
    })

    test('a ValueControl panel in a Drawer closes alone on Escape', async ({
      page,
    }) => {
      await page.evaluate(() => {
        const { ui, h, mount } = window.harness
        window.calls = []
        return mount(
          h(
            'main',
            null,
            h('h1', null, 'Page'),
            h(
              ui.Drawer,
              {
                open: true,
                title: 'Person',
                onClose: () => window.calls.push(['close']),
              } as never,
              h(ui.ValueControl, {
                name: 'Scope',
                value: 'Whole study',
                children: h('p', null, 'Pick a scope.'),
              }),
            ),
          ),
        )
      })
      await page.locator('.mc-value-control-trigger').click()
      await expect(page.locator('.mc-popover')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.locator('.mc-popover')).toBeHidden()
      expect(await page.evaluate(() => window.calls.length)).toBe(0)
      await expect(page.getByRole('dialog', { name: 'Person' })).toBeVisible()
    })

    test('a Popover or Menu replaces an open Float', async ({ page }) => {
      await page.evaluate(() => {
        const { ui, h, mount } = window.harness
        return mount(
          h(
            'main',
            null,
            h('h1', null, 'Page'),
            h(ui.DisplayControls),
            h(ui.Popover, { trigger: 'About', children: h('p', null, 'Hi') }),
          ),
        )
      })
      const display = page.getByRole('button', { name: 'Display' })
      await display.click()
      await expect(display).toHaveAttribute('aria-expanded', 'true')
      await page.getByRole('button', { name: 'About' }).focus()
      await page.keyboard.press('Enter')
      await expect(page.locator('.mc-popover')).toBeVisible()
      await expect(display).toHaveAttribute('aria-expanded', 'false')
    })

    test('a drawer is replaced by the next one opened', async ({ page }) => {
      await page.evaluate(() => {
        const { ui, h, mount } = window.harness
        window.calls = []
        const drawer = (title: string, open: boolean) =>
          h(ui.Drawer, {
            key: title,
            open,
            title,
            onClose: () => window.calls.push([title]),
          })
        const render = (second: boolean) =>
          mount(
            h(
              'main',
              null,
              h('h1', null, 'Page'),
              drawer('First', true),
              drawer('Second', second),
            ),
          )
        ;(window as unknown as { second: () => void }).second = () =>
          void render(true)
        return render(false)
      })
      await page.evaluate(() =>
        (window as unknown as { second: () => void }).second(),
      )
      await expect
        .poll(() => page.evaluate(() => window.calls))
        .toEqual([['First']])
    })

    test('a Float returns focus to its button on Escape and on a press on nothing', async ({
      page,
    }) => {
      await page.evaluate(() => {
        const { ui, h, mount } = window.harness
        return mount(
          h('main', null, h('h1', null, 'Page'), h(ui.DisplayControls)),
        )
      })
      const button = page.getByRole('button', { name: 'Display' })
      const open = async () => {
        await button.click()
        await expect(button).toHaveAttribute('aria-expanded', 'true')
        await expect(page.getByRole('radio', { checked: true })).toBeFocused()
      }
      await open()
      await page.keyboard.press('Escape')
      await expect(button).toHaveAttribute('aria-expanded', 'false')
      await expect(button).toBeFocused()

      await open()
      await page.mouse.click(5, 5)
      await expect(button).toHaveAttribute('aria-expanded', 'false')
      await expect(button).toBeFocused()
    })
  })
