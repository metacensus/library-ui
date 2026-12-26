import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { ReactNode } from 'react'
import { expectAccessible, runsAxe } from './review-desk'
import { faded } from './rules/fade'
import { landed } from './rules/motion'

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

    test('only one popover is open: a second card replaces the first', async ({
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
              ui.Dialog,
              {
                side: 'end',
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

    test('a drawer is replaced by the next one opened', async ({ page }) => {
      await page.evaluate(() => {
        const { ui, h, mount } = window.harness
        window.calls = []
        const drawer = (title: string, open: boolean) =>
          h(ui.Dialog, {
            side: 'end',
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
  })

// A popover never opens a popover: a Popover or Menu in one opens focus mode,
// over the panel that holds it; a hover card or ValueControl stacks above it.
for (const reducedMotion of ['no-preference', 'reduce'] as const)
  test.describe(`nested overlays with ${reducedMotion} motion`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/')
      await page.emulateMedia({ reducedMotion })
    })

    const nest = (
      page: Page,
      inner:
        | 'popover'
        | 'opener'
        | 'menu'
        | 'choice'
        | 'combobox'
        | 'card'
        | 'ref'
        | 'value',
    ) =>
      page.evaluate((inner) => {
        const { ui, h, mount } = window.harness
        window.calls = []
        const content = {
          popover: h(ui.Popover, {
            trigger: 'More',
            children: h('p', null, 'Deeper.'),
          }),
          opener: h(ui.Popover, {
            opener: h('button', { 'aria-label': 'Sort and filter Year' }),
            label: 'Year',
            children: h('p', null, 'Deeper.'),
          }),
          menu: h(ui.Menu, {
            trigger: 'Actions',
            items: [{ id: 'a', label: 'Archive' }],
            onAction: (id: string) => window.calls.push(['action', id]),
          }),
          choice: h(ui.Menu, {
            trigger: 'Order',
            items: [
              { id: 'a', label: 'Newest' },
              { id: 'b', label: 'Oldest' },
            ],
            selectionMode: 'single',
            selected: 'a',
            onSelectionChange: (id: string) =>
              window.calls.push(['choose', id]),
            onAction: (id: string) => window.calls.push(['action', id]),
          }),
          combobox: h(ui.Combobox<{ id: string }>, {
            'aria-label': 'Topic',
            items: [{ id: 'Dosing' }, { id: 'Warfarin' }],
            itemKey: (t) => t.id,
            itemLabel: (t) => t.id,
            onChange: (key: string | null) =>
              window.calls.push(['change', key]),
          }),
          ref: h(ui.EntityRef, {
            href: '#task',
            kind: 'Task',
            facts: ['Assigned to Casey Sample 3'],
            children: 'Wave 4 counts',
          }),
          value: h(ui.ValueControl, {
            name: 'Scope',
            value: 'Whole study',
            children: h('p', null, 'Pick a scope.'),
          }),
          card: h(
            ui.ContributorCard,
            { name: 'Ada Example', level: 2 },
            h('p', null, `A bio. ${'Long enough to be clamped. '.repeat(40)}`),
          ),
        }[inner]
        return mount(
          h(
            'main',
            null,
            h('h1', null, 'Page'),
            h(ui.Popover, { trigger: 'Outer', children: content }),
          ),
        )
      }, inner)

    const outer = (page: Page) => page.getByRole('button', { name: 'Outer' })
    const panel = (page: Page) => page.locator('.mc-popover-surface')

    test('a Popover in a Popover opens focus mode over it, and Escape steps back', async ({
      page,
    }) => {
      await nest(page, 'popover')
      await outer(page).click()
      await page.getByRole('button', { name: 'More' }).click()
      const focus = page.getByRole('dialog', { name: 'More' })
      await expect(focus).toBeVisible()
      await expect(focus.getByText('Deeper.')).toBeVisible()
      await expect(panel(page)).toHaveCount(1)
      await faded(page)
      if (runsAxe(page)) {
        const { violations } = await new AxeBuilder({ page })
          .exclude('.mc-popover')
          .analyze()
        expect(violations).toEqual([])
      }
      await page.keyboard.press('Escape')
      await expect(focus).toBeHidden()
      await expect(page.getByRole('button', { name: 'More' })).toBeFocused()
      await expect(panel(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(panel(page)).toBeHidden()
      await expect(outer(page)).toBeFocused()
    })

    test('a Popover with an opener in a Popover opens focus mode titled by its label, and Escape steps back to the opener', async ({
      page,
    }) => {
      await nest(page, 'opener')
      await outer(page).click()
      const opener = page.getByRole('button', { name: 'Sort and filter Year' })
      await opener.click()
      const focus = page.getByRole('dialog', { name: 'Year' })
      await expect(focus).toBeVisible()
      await expect(focus.getByText('Deeper.')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(focus).toBeHidden()
      await expect(opener).toBeFocused()
      await expect(panel(page)).toBeVisible()
    })

    test('a Menu in a Popover opens its items in focus mode, and an action closes it', async ({
      page,
    }) => {
      await nest(page, 'menu')
      await outer(page).click()
      await page.getByRole('button', { name: 'Actions' }).click()
      await expect(page.getByRole('dialog', { name: 'Actions' })).toBeVisible()
      await page.getByRole('menuitem', { name: 'Archive' }).click()
      expect(await page.evaluate(() => window.calls)).toEqual([['action', 'a']])
      await expect(page.getByRole('dialog', { name: 'Actions' })).toBeHidden()
      await expect(panel(page)).toBeVisible()
    })

    test('a single-choice Menu in a Popover opens its choices in focus mode, and a choice closes it, the checked one calling `onAction` alone', async ({
      page,
    }) => {
      await nest(page, 'choice')
      await outer(page).click()
      const focus = page.getByRole('dialog', { name: 'Order' })
      await page.getByRole('button', { name: 'Order' }).click()
      await expect(focus).toBeVisible()
      await page.getByRole('menuitemradio', { name: 'Oldest' }).click()
      await expect(focus).toBeHidden()
      await expect(panel(page)).toBeVisible()
      await page.getByRole('button', { name: 'Order' }).click()
      await expect(
        page.getByRole('menuitemradio', { name: 'Newest' }),
      ).toHaveAttribute('aria-checked', 'true')
      await page.getByRole('menuitemradio', { name: 'Newest' }).click()
      await expect(focus).toBeHidden()
      await expect(panel(page)).toBeVisible()
      const calls = await page.evaluate(() => window.calls)
      expect(calls).toHaveLength(3)
      expect(calls.slice(0, 2)).toEqual(
        expect.arrayContaining([
          ['action', 'b'],
          ['choose', 'b'],
        ]),
      )
      expect(calls[2]).toEqual(['action', 'a'])
    })

    test('a Combobox in a Popover opens its list, and Escape closes only the list', async ({
      page,
    }) => {
      await nest(page, 'combobox')
      await outer(page).click()
      const input = page.getByRole('combobox', { name: 'Topic' })
      await input.focus()
      await page.keyboard.press('ArrowDown')
      await expect(page.getByRole('option', { name: 'Warfarin' })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('option')).toHaveCount(0)
      await expect(panel(page)).toBeVisible()
      await input.focus()
      await page.keyboard.press('ArrowDown')
      await page.getByRole('option', { name: 'Warfarin' }).click()
      expect(await page.evaluate(() => window.calls)).toEqual([
        ['change', 'Warfarin'],
      ])
      await expect(panel(page)).toBeVisible()
    })

    test('a hover card in a Popover stacks above it, and Escape closes the card first', async ({
      page,
    }) => {
      await nest(page, 'card')
      await outer(page).click()
      await page
        .getByRole('heading', { name: 'Ada Example' })
        .hover({ force: true })
      const card = page.locator('.mc-contributor-panel')
      await expect(card).toHaveCount(1)
      await expect(page.locator('.mc-popover-surface')).toHaveCount(2)
      await page.keyboard.press('Escape')
      await expect(card).toHaveCount(0)
      await expect(panel(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(panel(page)).toBeHidden()
    })

    test('a DataTable Filters panel is a popover on the surface, closed alone by Escape', async ({
      page,
    }) => {
      await page.evaluate(() => {
        const { ui, h, mount } = window.harness
        const rows = [
          { id: 1, name: 'Wave 1', country: 'Chile' },
          { id: 2, name: 'Wave 2', country: 'Kenya' },
        ]
        return mount(
          h(
            'main',
            null,
            h('h1', null, 'Data'),
            h(ui.DataTable<(typeof rows)[number]>, {
              label: 'Surveys',
              rows,
              rowKey: (r) => r.id,
              columns: [
                { key: 'name', header: 'Name', sortable: true },
                { key: 'country', header: 'Country', facet: true },
              ],
            }),
          ),
        )
      })
      const head = page.getByRole('button', { name: /^Filters/ })
      await head.click()
      const panel = page.getByRole('dialog', { name: /^Filters/ })
      await expect(panel).toBeVisible()
      await faded(page)
      const width = await panel.evaluate(
        (e) => e.closest('.mc-popover')!.getBoundingClientRect().width,
      )
      expect(width).toBeGreaterThanOrEqual(320)
      expect(width).toBeLessThanOrEqual(480)
      await page.keyboard.press('Escape')
      await expect(panel).toBeHidden()
      await expect(head).toBeFocused()
    })

    test('an EntityRef preview in a Popover stacks above it, and Escape closes the preview first', async ({
      page,
    }) => {
      await nest(page, 'ref')
      await outer(page).click()
      await page.mouse.move(1, 1)
      // Moved to by its box once the panel has grown in: an actionability
      // check reads the panel's content as covering the link.
      await landed(page)
      const box = (await page.locator('a[href="#task"]').boundingBox())!
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      const open = page.locator('.mc-popover-surface')
      await expect(open).toHaveCount(2)
      await expect(page.locator('.mc-entity-ref-preview')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(open).toHaveCount(1)
      await page.keyboard.press('Escape')
      await expect(open).toHaveCount(0)
    })

    test('a ValueControl panel in a Popover stacks above it, and Escape closes the panel first', async ({
      page,
    }) => {
      await nest(page, 'value')
      await outer(page).click()
      await page.locator('.mc-value-control-trigger').click()
      const open = page.locator('.mc-popover-surface')
      await expect(open).toHaveCount(2)
      await page.keyboard.press('Escape')
      await expect(open).toHaveCount(1)
      await page.keyboard.press('Escape')
      await expect(open).toHaveCount(0)
    })

    test('a DataTable Filters panel in a Popover is above it in the stack: Escape closes the panel alone', async ({
      page,
    }) => {
      await page.evaluate(() => {
        const { ui, h, mount } = window.harness
        const rows = [{ id: 1, name: 'Wave 1', country: 'Chile' }]
        return mount(
          h(
            'main',
            null,
            h('h1', null, 'Data'),
            h(ui.Popover, {
              trigger: 'Outer',
              children: h(ui.DataTable<(typeof rows)[number]>, {
                label: 'Surveys',
                rows,
                rowKey: (r) => r.id,
                columns: [{ key: 'country', header: 'Country', facet: true }],
              }),
            }),
          ),
        )
      })
      await page.getByRole('button', { name: 'Outer' }).click()
      const head = page.getByRole('button', { name: /^Filters/ })
      await head.click()
      await expect(page.getByRole('dialog', { name: /^Filters/ })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog', { name: /^Filters/ })).toBeHidden()
      await expect(page.getByRole('dialog', { name: 'Outer' })).toBeVisible()
    })
  })

// A ConfirmDialog stacks over an open Dialog, a named exception to focus
// mode's one-at-a-time rule: the Dialog stays open beneath it.
for (const reducedMotion of ['no-preference', 'reduce'] as const)
  for (const placed of ['beside', 'inside'] as const)
    test.describe(`a ConfirmDialog ${placed} a Dialog with ${reducedMotion} motion`, () => {
      test.beforeEach(async ({ page }) => {
        await page.goto('/')
        await page.emulateMedia({ reducedMotion })
        await page.evaluate((placed) => {
          const { ui, h, mount } = window.harness
          window.calls = []
          const render = (form: boolean, ask: boolean) => {
            const confirm = h(ui.ConfirmDialog, {
              open: ask,
              title: 'Delete this record?',
              confirmLabel: 'Delete record',
              danger: true,
              children: 'It cannot be restored.',
              onClose: () => {
                window.calls.push(['keep'])
                void render(true, false)
              },
              onConfirm: () => {
                window.calls.push([
                  'delete',
                  String(document.querySelectorAll('dialog[open]').length),
                ])
                void render(true, false)
              },
            })
            return mount(
              h(
                'main',
                null,
                h('h1', null, 'Page'),
                h(
                  ui.Dialog,
                  {
                    open: form,
                    title: 'Edit record',
                    onClose: () => {
                      window.calls.push(['close'])
                      void render(false, false)
                    },
                  },
                  h('input', { 'aria-label': 'Name' }),
                  h(
                    'button',
                    { id: 'delete', onClick: () => void render(true, true) },
                    'Delete',
                  ),
                  placed === 'inside' ? confirm : null,
                ),
                placed === 'beside' ? confirm : null,
              ),
            )
          }
          return render(true, false)
        }, placed)
        await expect(
          page.getByRole('dialog', { name: 'Edit record' }),
        ).toBeVisible()
        await faded(page)
        await page.locator('#delete').focus()
        await page.keyboard.press('Enter')
        await expect(page.getByRole('alertdialog')).toBeVisible()
        await faded(page)
      })

      const form = (page: Page) =>
        page.getByRole('dialog', { name: 'Edit record', includeHidden: true })

      test('it opens over the Dialog, which stays open beneath it', async ({
        page,
      }) => {
        await expect(page.locator('dialog[open]')).toHaveCount(2)
        await expect(page.getByRole('alertdialog')).toHaveAccessibleName(
          'Delete this record?',
        )
        expect(
          (await page.getByRole('alertdialog').boundingBox())!.width,
        ).toBeLessThanOrEqual(480)
        await expect(
          page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }),
        ).toBeFocused()
        expect(await closes(page)).toBe(0)
        await expectAccessible(page)
      })

      test('Cancel returns to the form with focus on Delete', async ({
        page,
      }) => {
        await page.getByRole('button', { name: 'Cancel' }).click()
        await expect(page.getByRole('alertdialog')).toBeHidden()
        await expect(form(page)).toBeVisible()
        await expect(page.locator('#delete')).toBeFocused()
        await expect
          .poll(() => page.evaluate(() => window.calls))
          .toEqual([['keep']])
      })

      test('Escape closes the ConfirmDialog alone, then the Dialog', async ({
        page,
      }) => {
        await page.keyboard.press('Escape')
        await expect(page.getByRole('alertdialog')).toBeHidden()
        await expect(form(page)).toBeVisible()
        await expect(page.locator('#delete')).toBeFocused()
        expect(await closes(page)).toBe(1)
        await page.keyboard.press('Escape')
        await expect(form(page)).toBeHidden()
        await expect
          .poll(() => page.evaluate(() => window.calls))
          .toEqual([['keep'], ['close']])
      })

      test('the confirm runs its handler with the Dialog still mounted', async ({
        page,
      }) => {
        await page.getByRole('button', { name: 'Delete record' }).click()
        await expect(page.getByRole('alertdialog')).toBeHidden()
        await expect(form(page)).toBeVisible()
        await expect
          .poll(() => page.evaluate(() => window.calls))
          .toEqual([['delete', '2']])
      })
    })

// A ConfirmDialog is open one at a time, and a Dialog opened over it closes it.
for (const reducedMotion of ['no-preference', 'reduce'] as const)
  test.describe(`ConfirmDialogs and Dialogs with ${reducedMotion} motion`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/')
      await page.emulateMedia({ reducedMotion })
    })

    const ask = (page: Page) =>
      page.evaluate(() => {
        const { ui, h, mount } = window.harness
        window.calls = []
        const render = (a: boolean, b: boolean) =>
          mount(
            h(
              'main',
              null,
              h('h1', null, 'Page'),
              h(ui.ConfirmDialog, {
                open: a,
                title: 'First?',
                children: 'One.',
                confirmLabel: 'Go',
                onConfirm() {},
                onClose: () => {
                  window.calls.push(['first'])
                  void render(false, b)
                },
              }),
              h(ui.ConfirmDialog, {
                open: b,
                title: 'Second?',
                children: 'Two.',
                confirmLabel: 'Go',
                onConfirm() {},
                onClose() {},
              }),
            ),
          )
        ;(window as unknown as { both: typeof render }).both = render
        return render(true, false)
      })
    const both = (page: Page) =>
      page.evaluate(() =>
        (window as unknown as { both: (a: boolean, b: boolean) => void }).both(
          true,
          true,
        ),
      )

    test('a second ConfirmDialog replaces the first, which calls onCancel', async ({
      page,
    }) => {
      await ask(page)
      await expect(page.getByRole('alertdialog')).toHaveAccessibleName('First?')
      await both(page)
      await expect(
        page.getByRole('alertdialog', { name: 'Second?' }),
      ).toBeVisible()
      await expect(page.getByRole('alertdialog')).toHaveCount(1)
      await expect
        .poll(() => page.evaluate(() => window.calls))
        .toEqual([['first']])
    })

    test('a Dialog opened over a ConfirmDialog closes it', async ({ page }) => {
      await page.evaluate(() => {
        const { ui, h, mount } = window.harness
        window.calls = []
        const render = (ask: boolean, over: boolean) =>
          mount(
            h(
              'main',
              null,
              h(ui.ConfirmDialog, {
                open: ask,
                title: 'First?',
                children: 'One.',
                confirmLabel: 'Go',
                onConfirm() {},
                onClose: () => {
                  window.calls.push(['first'])
                  void render(false, over)
                },
              }),
              h(ui.Dialog, { open: over, label: 'Over', onClose() {} }),
            ),
          )
        ;(window as unknown as { both: typeof render }).both = render
        return render(true, false)
      })
      await expect(page.getByRole('alertdialog')).toBeVisible()
      await both(page)
      await expect(page.getByRole('dialog', { name: 'Over' })).toBeVisible()
      await expect(page.getByRole('alertdialog')).toBeHidden()
      await expect
        .poll(() => page.evaluate(() => window.calls))
        .toEqual([['first']])
    })
  })

// A focus mode opened inside an open Dialog, directly or through a Popover,
// is a breadcrumb level of that Dialog: it joins the trail after the caller's
// levels, and the Dialog's `onClose` fires only when the Dialog itself closes.
for (const reducedMotion of ['no-preference', 'reduce'] as const)
  test.describe(`focus mode inside a Dialog with ${reducedMotion} motion`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/')
      await page.emulateMedia({ reducedMotion })
    })

    /** A Dialog "Layer" logging `close`, over `content`; `busy` holds it. A
     *  `levels` Dialog starts with one caller level, "Note", whose content
     *  is `content`, and logs `['back', depth]`. A `page` Dialog is a
     *  `levels` Dialog rooted at the page "Layer", with no title. A `direct` Dialog's content
     *  opens a `Dialog` "Inner" inside it. */
    const mountIn = (
      page: Page,
      content: 'popover' | 'three' | 'menu' | 'direct' | 'levels' | 'page',
      busy = false,
    ) =>
      page.evaluate(
        ([content, busy]) => {
          const { ui, h, mount } = window.harness
          window.calls = []
          let inner = false
          let levels: { title: string; content: ReactNode }[] = []
          const more = (deeper: ReactNode) =>
            h(ui.Popover, {
              trigger: 'Outer',
              children: h(ui.Popover, { trigger: 'More', children: deeper }),
            })
          const body = () =>
            ({
              popover: more(h('p', null, 'Deeper.')),
              three: more(
                h(
                  'div',
                  null,
                  h('p', null, 'Deeper.'),
                  h(ui.Popover, {
                    trigger: 'Further',
                    children: h(ui.Popover, {
                      trigger: 'Deepest',
                      children: h('p', null, 'Bottom.'),
                    }),
                  }),
                ),
              ),
              menu: h(ui.Popover, {
                trigger: 'Outer',
                children: h(ui.Menu, {
                  trigger: 'Actions',
                  items: [{ id: 'a', label: 'Archive' }],
                  onAction: (id: string) => window.calls.push(['action', id]),
                }),
              }),
              direct: h(
                'button',
                {
                  onClick: () => {
                    inner = true
                    void render(true)
                  },
                },
                'Open inner',
              ),
              levels: h('p', null, 'Root.'),
              page: null,
            })[content]
          const render = (open: boolean): Promise<void> =>
            mount(
              h(
                'main',
                null,
                h('button', { id: 'page' }, 'Page'),
                h(
                  ui.Dialog,
                  {
                    open,
                    title: content === 'page' ? undefined : 'Layer',
                    page: content === 'page' ? 'Layer' : undefined,
                    busy,
                    levels:
                      content === 'levels' || content === 'page'
                        ? levels
                        : undefined,
                    onBack: (depth: number) => {
                      window.calls.push(['back', depth])
                      levels = levels.slice(0, depth)
                      void render(true)
                    },
                    onClose: () => {
                      window.calls.push(['close'])
                      void render(false)
                    },
                  } as never,
                  body(),
                  content === 'direct' &&
                    h(
                      ui.Dialog,
                      {
                        open: inner,
                        title: 'Inner',
                        onClose: () => {
                          window.calls.push(['inner'])
                          inner = false
                          void render(true)
                        },
                      } as never,
                      h('p', null, 'Inner body.'),
                    ),
                ),
              ),
            )
          if (content === 'levels' || content === 'page')
            levels = [{ title: 'Note', content: more(h('p', null, 'Deeper.')) }]
          ;(window as unknown as { show: typeof render }).show = render
          return render(true)
        },
        [content, busy] as const,
      )

    const reopen = (page: Page) =>
      page.evaluate(() =>
        (window as unknown as { show: (o: boolean) => void }).show(true),
      )
    const trail = (page: Page) =>
      page.getByRole('navigation', { name: 'Breadcrumb' })
    const calls = (page: Page) => page.evaluate(() => window.calls)
    const popover = (page: Page) => page.locator('.mc-popover-surface')

    const openMore = async (page: Page) => {
      await page.getByRole('button', { name: 'Outer' }).click()
      await page.getByRole('button', { name: 'More' }).click()
    }

    test('a Popover in a Popover is a crumb of the Dialog, which stays open', async ({
      page,
    }) => {
      await mountIn(page, 'popover')
      await openMore(page)
      await expect(
        trail(page).getByRole('button', { name: 'Layer' }),
      ).toBeVisible()
      await expect(
        trail(page).getByRole('heading', { name: 'More' }),
      ).toHaveAttribute('aria-current', 'page')
      await expect(page.getByText('Deeper.')).toBeVisible()
      await expect(page.locator('dialog[open]')).toHaveCount(1)
      await expect(popover(page)).toBeHidden()
      expect(await calls(page)).toEqual([])
      await faded(page)
      if (runsAxe(page)) {
        const { violations } = await new AxeBuilder({ page })
          .exclude('.mc-popover')
          .analyze()
        expect(violations).toEqual([])
      }
    })

    test('Escape steps back to the panel, closes it, then closes the Dialog once', async ({
      page,
    }) => {
      await mountIn(page, 'popover')
      await openMore(page)
      await page.keyboard.press('Escape')
      await expect(page.getByRole('navigation')).toHaveCount(0)
      await expect(popover(page)).toBeVisible()
      await expect(page.getByRole('button', { name: 'More' })).toBeFocused()
      await expect(page.locator('dialog[open]')).toHaveCount(1)
      await page.keyboard.press('Escape')
      await expect(popover(page)).toBeHidden()
      await expect(page.locator('dialog[open]')).toHaveCount(1)
      expect(await calls(page)).toEqual([])
      await page.keyboard.press('Escape')
      await expect(page.locator('dialog[open]')).toHaveCount(0)
      expect(await calls(page)).toEqual([['close']])
    })

    test('a third level joins the trail, and a crumb to the root closes both', async ({
      page,
    }) => {
      await mountIn(page, 'three')
      await openMore(page)
      await page.getByRole('button', { name: 'Further' }).click()
      await page.getByRole('button', { name: 'Deepest' }).click()
      await expect(page.getByText('Bottom.')).toBeVisible()
      await expect(trail(page).getByRole('listitem')).toHaveText([
        'Layer',
        'More',
        'Deepest',
      ])
      await trail(page).getByRole('button', { name: 'More' }).click()
      await expect(trail(page).getByRole('listitem')).toHaveCount(2)
      await expect(page.getByText('Deeper.')).toBeVisible()
      await expect(popover(page)).toHaveCount(2)
      await page.getByRole('button', { name: 'Deepest' }).click()
      await trail(page).getByRole('button', { name: 'Layer' }).click()
      await expect(page.getByRole('navigation')).toHaveCount(0)
      await expect(page.locator('dialog[open]')).toHaveCount(1)
      expect(await calls(page)).toEqual([])
    })

    test('a Menu action in a nested focus mode closes that level only', async ({
      page,
    }) => {
      await mountIn(page, 'menu')
      await page.getByRole('button', { name: 'Outer' }).click()
      await page.getByRole('button', { name: 'Actions' }).click()
      await expect(
        trail(page).getByRole('heading', { name: 'Actions' }),
      ).toBeVisible()
      await page.getByRole('menuitem', { name: 'Archive' }).click()
      expect(await calls(page)).toEqual([['action', 'a']])
      await expect(page.getByRole('navigation')).toHaveCount(0)
      await expect(popover(page)).toBeVisible()
      await expect(page.locator('dialog[open]')).toHaveCount(1)
    })

    test('a Dialog inside a Dialog is a level of it', async ({ page }) => {
      await mountIn(page, 'direct')
      await page.getByRole('button', { name: 'Open inner' }).click()
      await expect(page.getByText('Inner body.')).toBeVisible()
      await expect(page.locator('dialog[open]')).toHaveCount(1)
      await expect(trail(page).getByRole('listitem')).toHaveText([
        'Layer',
        'Inner',
      ])
      await trail(page).getByRole('button', { name: 'Layer' }).click()
      await expect(
        page.getByRole('button', { name: 'Open inner' }),
      ).toBeVisible()
      expect(await calls(page)).toEqual([['inner']])
    })

    test('the library level follows the caller levels; stepping below them calls onBack', async ({
      page,
    }) => {
      await mountIn(page, 'levels')
      await expect(trail(page).getByRole('listitem')).toHaveText([
        'Layer',
        'Note',
      ])
      await openMore(page)
      await expect(trail(page).getByRole('listitem')).toHaveText([
        'Layer',
        'Note',
        'More',
      ])
      await page.keyboard.press('Escape')
      await expect(trail(page).getByRole('listitem')).toHaveText([
        'Layer',
        'Note',
      ])
      expect(await calls(page)).toEqual([])
      await page.getByRole('button', { name: 'More' }).click()
      await trail(page).getByRole('button', { name: 'Layer' }).click()
      await expect(page.getByRole('navigation')).toHaveCount(0)
      await expect(page.getByText('Root.')).toBeVisible()
      expect(await calls(page)).toEqual([['back', 0]])
    })

    test('a page-rooted Dialog under a panel: the page crumb pops the panel, then closes through onClose', async ({
      page,
    }) => {
      await mountIn(page, 'page')
      await expect(page.getByText('Root.')).toHaveCount(0)
      await openMore(page)
      await expect(trail(page).getByRole('listitem')).toHaveText([
        'Layer',
        'Note',
        'More',
      ])
      await trail(page).getByRole('button', { name: 'Layer' }).click()
      await expect(page.locator('dialog[open]')).toHaveCount(0)
      await expect(page.locator('[inert]')).toHaveCount(0)
      expect(await calls(page)).toEqual([['close']])
    })

    test('a page-rooted Dialog stepping back to its first level closes the panel and keeps the Dialog', async ({
      page,
    }) => {
      await mountIn(page, 'page')
      await openMore(page)
      await page.keyboard.press('Escape')
      await expect(trail(page).getByRole('listitem')).toHaveText([
        'Layer',
        'Note',
      ])
      await expect(page.locator('dialog[open]')).toHaveCount(1)
      expect(await calls(page)).toEqual([])
    })

    test('closing the Dialog resets each nested opener', async ({ page }) => {
      await mountIn(page, 'popover')
      await openMore(page)
      await page.getByRole('button', { name: 'Close' }).click()
      await expect(page.locator('dialog[open]')).toHaveCount(0)
      expect(await calls(page)).toEqual([['close']])
      await reopen(page)
      await expect(page.locator('dialog[open]')).toHaveCount(1)
      await expect(page.getByRole('navigation')).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Outer' })).toBeVisible()
    })

    test('closing the Dialog under a level closes the panel beneath it', async ({
      page,
    }) => {
      await mountIn(page, 'popover')
      await openMore(page)
      await page.getByRole('button', { name: 'Close' }).click()
      // Off the X, whose tooltip would otherwise open under the pointer once
      // the Dialog is back, and take the Escape.
      await page.mouse.move(0, 0)
      await expect(page.locator('dialog[open]')).toHaveCount(0)
      await expect(page.locator('[inert]')).toHaveCount(0)
      await expect(page.locator('#page')).toBeEnabled()
      await reopen(page)
      await expect(page.getByRole('heading', { name: 'Layer' })).toBeFocused()
      await expect(popover(page)).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(page.locator('dialog[open]')).toHaveCount(0)
      expect(await calls(page)).toEqual([['close'], ['close']])
    })

    test('a host setting open false under a level and a panel leaves nothing inert or open', async ({
      page,
    }) => {
      await mountIn(page, 'levels')
      await openMore(page)
      await expect(trail(page).getByRole('listitem')).toHaveText([
        'Layer',
        'Note',
        'More',
      ])
      await page.evaluate(() =>
        (window as unknown as { show: (o: boolean) => void }).show(false),
      )
      await expect(page.locator('dialog[open]')).toHaveCount(0)
      await expect(page.locator('[inert]')).toHaveCount(0)
      await reopen(page)
      await expect(page.locator('dialog[open]')).toHaveCount(1)
      await expect(page.locator('[inert]')).toHaveCount(0)
      await expect(popover(page)).toHaveCount(0)
    })

    test('the header is inert while a panel is open and no level shows', async ({
      page,
    }) => {
      await mountIn(page, 'popover')
      await page.getByRole('button', { name: 'Outer' }).click()
      await expect(popover(page)).toBeVisible()
      await expect(page.locator('.mc-dialog-header').first()).toHaveJSProperty(
        'inert',
        true,
      )
    })

    test('a busy Dialog holds the nested level: crumbs and Escape do nothing', async ({
      page,
    }) => {
      await mountIn(page, 'popover', true)
      await openMore(page)
      const crumb = trail(page).getByRole('button', { name: 'Layer' })
      await expect(crumb).toHaveAttribute('aria-disabled', 'true')
      await crumb.click({ force: true })
      await page.keyboard.press('Escape')
      await expect(
        trail(page).getByRole('heading', { name: 'More' }),
      ).toBeVisible()
      expect(await calls(page)).toEqual([])
    })
  })

test('Escape in a popover returns focus to its trigger, and with its opener gone, a Drawer opened from it returns there', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const render = (open: boolean): Promise<void> =>
      mount(
        h(
          'main',
          null,
          h(ui.Popover, {
            trigger: 'Actions',
            children: (closePopover: () => void) =>
              h(
                'button',
                {
                  onClick: () => {
                    closePopover()
                    void render(true)
                  },
                },
                'Details',
              ),
          }),
          h(ui.Dialog, {
            side: 'end',
            open,
            title: 'Person',
            onClose: () => void render(false),
          }),
        ),
      )
    return render(false)
  })
  const actions = page.getByRole('button', { name: 'Actions' })
  await actions.click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Details' })).toHaveCount(0)
  await expect(actions).toBeFocused()
  await actions.click()
  await page.getByRole('button', { name: 'Details' }).click()
  await expect(page.getByRole('dialog', { name: 'Person' })).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('dialog', { name: 'Person' })).toHaveCount(0)
  await expect(actions).toBeFocused()
})
