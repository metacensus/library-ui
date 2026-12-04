import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Compile-only: what will happen is required. */
export function typeChecks(ui: typeof window.harness.ui) {
  const props = {
    open: true,
    title: 'Close this survey?',
    confirmLabel: 'Close survey',
    onConfirm() {},
    onCancel() {},
  }
  ui.ConfirmDialog({ ...props, children: 'It stops collecting.' })
  // @ts-expect-error a question that says nothing of what will happen
  ui.ConfirmDialog(props)
}

/** Mounts a trigger and a ConfirmDialog whose `onCancel` and `onConfirm` are
 *  logged to `window.calls` and close it, as a parent would. */
async function show(page: Page, opts: { open: boolean; danger?: boolean }) {
  await page.evaluate((opts) => {
    const { ui, h, mount } = window.harness
    window.calls = []
    const render = (open: boolean) =>
      mount(
        h(
          'main',
          null,
          h('h1', null, 'Page'),
          h(
            'button',
            { id: 'opener', onClick: () => void render(true) },
            'Open',
          ),
          h(ui.ConfirmDialog, {
            children: h(
              'p',
              null,
              'It stops collecting responses, and cannot reopen.',
            ),
            open,
            danger: opts.danger,
            title: 'Close this survey?',
            confirmLabel: 'Close survey',
            onConfirm: () => {
              window.calls.push(['confirm'])
              void render(false)
            },
            onCancel: () => {
              window.calls.push(['cancel'])
              void render(false)
            },
          }),
        ),
      )
    return render(opts.open)
  }, opts)
}

const calls = (page: Page) => page.evaluate(() => window.calls.flat())
const dialog = (page: Page) => page.getByRole('alertdialog')
/** Opens it from the keyboard, as a reader would: a click on a button does not
 *  focus it in WebKit, so it would have nothing to return focus to. */
const open = async (page: Page) => {
  await page.locator('#opener').focus()
  await page.keyboard.press('Enter')
}
const cancel = (page: Page) => page.getByRole('button', { name: 'Cancel' })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('open, it is an alertdialog named by its title and described by its body, with focus on Cancel', async ({
  page,
}) => {
  await show(page, { open: false })
  await page.locator('#opener').focus()
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('alertdialog', { name: 'Close this survey?' }),
  ).toBeVisible()
  await expect(dialog(page)).toHaveAccessibleDescription(
    'It stops collecting responses, and cannot reopen.',
  )
  await expect(cancel(page)).toBeFocused()
})

test('its two buttons are the only ones', async ({ page }) => {
  await show(page, { open: true })
  await expect(dialog(page).getByRole('button')).toHaveText([
    'Cancel',
    'Close survey',
  ])
})

test('Cancel calls onCancel once and returns focus to the opener', async ({
  page,
}) => {
  await show(page, { open: false })
  await open(page)
  await cancel(page).click()
  await expect(dialog(page)).toBeHidden()
  await expect(page.locator('#opener')).toBeFocused()
  expect(await calls(page)).toEqual(['cancel'])
})

test('Escape calls onCancel once and returns focus to the opener', async ({
  page,
}) => {
  await show(page, { open: false })
  await open(page)
  await expect(cancel(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  await expect(page.locator('#opener')).toBeFocused()
  expect(await calls(page)).toEqual(['cancel'])
})

test('a press on the backdrop calls onCancel once and returns focus to the opener', async ({
  page,
}) => {
  await show(page, { open: false })
  await open(page)
  await expect(dialog(page)).toBeVisible()
  await page.mouse.click(2, 2)
  await expect(dialog(page)).toBeHidden()
  await expect(page.locator('#opener')).toBeFocused()
  expect(await calls(page)).toEqual(['cancel'])
})

test('the confirm calls onConfirm once, and onCancel not at all', async ({
  page,
}) => {
  await show(page, { open: true })
  await page.getByRole('button', { name: 'Close survey' }).click()
  await expect(dialog(page)).toBeHidden()
  expect(await calls(page)).toEqual(['confirm'])
})

test('the confirm is Button’s danger variant only when danger is set', async ({
  page,
}) => {
  const confirm = page.getByRole('button', { name: 'Close survey' })
  await show(page, { open: true })
  await expect(confirm).toHaveClass(/mc-button-primary/)
  await show(page, { open: true, danger: true })
  await expect(confirm).toHaveClass(/mc-button-danger/)
})

for (const scheme of ['light', 'dark'] as const)
  for (const danger of [false, true])
    test(`it passes axe open in ${scheme}${danger ? ', danger' : ''}`, async ({
      page,
    }) => {
      await page.evaluate(
        (s) => document.documentElement.classList.add(s),
        scheme,
      )
      await show(page, { open: true, danger })
      await expect(dialog(page)).toBeVisible()
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    })
