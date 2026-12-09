import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { answering, baseURL, expectAccessible, screen } from './review-desk'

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
            // A focusable link first, so focus on Cancel is the component's own.
            children: h(
              'p',
              null,
              h('a', { href: '#terms' }, 'Terms'),
              ' It stops collecting responses, and cannot reopen.',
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
    'Terms It stops collecting responses, and cannot reopen.',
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
  await expect.poll(() => calls(page)).toEqual(['cancel'])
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
  await expect.poll(() => calls(page)).toEqual(['cancel'])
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
  await expect.poll(() => calls(page)).toEqual(['cancel'])
})

test('the confirm calls onConfirm once, and onCancel not at all', async ({
  page,
}) => {
  await show(page, { open: true })
  await page.getByRole('button', { name: 'Close survey' }).click()
  await expect(dialog(page)).toBeHidden()
  await expect.poll(() => calls(page)).toEqual(['confirm'])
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
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
            .analyze()
        ).violations,
      ).toEqual([])
      await page.setViewportSize({ width: 375, height: 812 })
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
        'the page scrolls sideways at 375px',
      ).toBeLessThanOrEqual(0)
    })

const notBody = (page: Page) =>
  expect
    .poll(() => page.evaluate(() => document.activeElement?.tagName))
    .not.toBe('BODY')

test.describe('in the sampler', () => {
  test.use({ baseURL })

  test('the catalogue’s step leaves focus on its Button after the confirm', async ({
    page,
  }) => {
    await page.goto('/confirm-dialog/')
    const step = page.getByRole('button', { name: 'Close survey' }).first()
    // Until the island hydrates the press does nothing, so press again.
    await expect(async () => {
      await step.focus()
      await page.keyboard.press('Enter')
      await expect(dialog(page)).toBeVisible({ timeout: 500 })
    }).toPass()
    await dialog(page).getByRole('button', { name: 'Close survey' }).focus()
    await page.keyboard.press('Enter')
    await expect(dialog(page)).toBeHidden()
    await expect(step).toBeFocused()
    await expect(step).toHaveAttribute('aria-disabled', 'true')
  })

  test('Review desk’s vote leaves focus on the choice taken after the confirm', async ({
    page,
  }) => {
    await answering(page, { latency: 0, failures: 0 })
    await page.goto('/app/#/topics/t-1/votes')
    const choice = screen(page, 'votes').getByRole('radio', { name: 'For' })
    // Until the island hydrates the press does nothing, so press again.
    await expect(async () => {
      await choice.focus()
      await page.keyboard.press('Space')
      await expect(dialog(page)).toBeVisible({ timeout: 500 })
    }).toPass()
    await expectAccessible(page)
    // Enter on the confirm takes the step. (WebKit's Tab skips buttons.)
    await dialog(page).getByRole('button', { name: 'Cast vote' }).focus()
    await page.keyboard.press('Enter')
    await expect(dialog(page)).toBeHidden()
    await notBody(page)
    await expect(choice).toBeFocused()
    await expect(choice).toBeChecked()
  })
})
