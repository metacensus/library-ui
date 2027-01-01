import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { baseURL, runsAxe, sideways, wcagTags } from './review-desk'
import { faded } from './rules/fade'

/** Compile-only: what will happen is required. */
export function typeChecks(ui: typeof window.harness.ui) {
  const props = {
    open: true,
    title: 'Close this survey?',
    confirmLabel: 'Close survey',
    onConfirm() {},
    onClose() {},
  }
  ui.ConfirmDialog({ ...props, children: 'It stops collecting.' })
  // @ts-expect-error a question that says nothing of what will happen
  ui.ConfirmDialog(props)
  const refusal = {
    open: true,
    title: 'This panel can’t be deleted',
    children: 'Two surveys still use it.',
    onClose() {},
  }
  ui.ConfirmDialog(refusal)
  // @ts-expect-error a confirm label with no step to take
  ui.ConfirmDialog({ ...refusal, confirmLabel: 'Delete' })
  // @ts-expect-error an empty confirm names no step
  ui.ConfirmDialog({ ...refusal, confirmLabel: '', onConfirm() {} })
  // @ts-expect-error danger with no confirm
  ui.ConfirmDialog({ ...refusal, danger: true })
}

/** Mounts a trigger and a ConfirmDialog whose `onClose` and `onConfirm` are
 *  logged to `window.calls` and close it, as a parent would; with `async`,
 *  `onConfirm` waits on `window.settle` and leaves closing to the dialog. */
async function show(
  page: Page,
  opts: {
    open: boolean
    danger?: boolean
    refused?: boolean
    async?: boolean
  },
) {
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
            onClose: () => {
              window.calls.push(['close'])
              void render(false)
            },
            ...(opts.refused
              ? { title: 'This panel can’t be deleted' }
              : {
                  title: 'Close this survey?',
                  danger: opts.danger,
                  confirmLabel: 'Close survey',
                  pendingLabel: 'Closing survey',
                  doneLabel: 'Survey closed',
                  onConfirm: opts.async
                    ? () => {
                        window.calls.push(['confirm'])
                        return new Promise<void>((resolve, reject) => {
                          window.settle = (ok) =>
                            ok
                              ? resolve()
                              : reject(new Error('The server did not answer.'))
                        })
                      }
                    : () => {
                        window.calls.push(['confirm'])
                        void render(false)
                      },
                }),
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

test('its two buttons are the only ones, the confirm first in its actions', async ({
  page,
}) => {
  await show(page, { open: true })
  const buttons = dialog(page).getByRole('button')
  await expect(buttons).toHaveCount(2)
  await expect(buttons.first()).toHaveAccessibleName('Close survey')
  await expect(buttons.last()).toHaveAccessibleName('Cancel')
})

declare global {
  interface Window {
    /** Settles the step the confirm is waiting on. */
    settle: (ok: boolean) => void
  }
}

test('a confirm whose step runs: pending, the dialog busy; done shows, then it closes', async ({
  page,
}) => {
  await show(page, { open: false, async: true })
  await open(page)
  const confirm = dialog(page).getByRole('button').first()
  await confirm.click()
  await expect(confirm).toHaveAccessibleName('Closing survey')
  await expect(dialog(page)).toHaveAttribute('aria-busy', 'true')
  await page.keyboard.press('Escape')
  await page.mouse.click(2, 2)
  await expect(dialog(page)).toBeVisible()
  // The shown wait holds 500ms, and the dialog closes 600ms after the step
  // settles: settled once the hold is up, done is drawn for the whole 600ms.
  await page.waitForTimeout(500)
  await page.evaluate(() => window.settle(true))
  await expect(confirm).toHaveAccessibleName('Survey closed')
  await expect(dialog(page)).toBeHidden()
  await expect(page.locator('#opener')).toBeFocused()
  await expect.poll(() => calls(page)).toEqual(['confirm', 'close'])
})

test('a confirm whose step fails stays open, saying why, and reads as its retry', async ({
  page,
}) => {
  await show(page, { open: false, async: true })
  await open(page)
  const confirm = dialog(page).getByRole('button').first()
  await confirm.click()
  await page.evaluate(() => window.settle(false))
  await expect(dialog(page).getByRole('alert')).toHaveText(
    'The server did not answer.',
  )
  await expect(confirm).toHaveAccessibleName('Try again')
  await expect(dialog(page)).not.toHaveAttribute('aria-busy')
  await confirm.click()
  await page.evaluate(() => window.settle(true))
  await expect(dialog(page)).toBeHidden()
  await expect.poll(() => calls(page)).toEqual(['confirm', 'confirm', 'close'])
})

test('Cancel calls onClose once and returns focus to the opener', async ({
  page,
}) => {
  await show(page, { open: false })
  await open(page)
  await cancel(page).click()
  await expect(dialog(page)).toBeHidden()
  await expect(page.locator('#opener')).toBeFocused()
  await expect.poll(() => calls(page)).toEqual(['close'])
})

test('Escape calls onClose once and returns focus to the opener', async ({
  page,
}) => {
  await show(page, { open: false })
  await open(page)
  await expect(cancel(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  await expect(page.locator('#opener')).toBeFocused()
  await expect.poll(() => calls(page)).toEqual(['close'])
})

test('a press on the backdrop calls onClose once and returns focus to the opener', async ({
  page,
}) => {
  await show(page, { open: false })
  await open(page)
  await expect(dialog(page)).toBeVisible()
  await page.mouse.click(2, 2)
  await expect(dialog(page)).toBeHidden()
  await expect(page.locator('#opener')).toBeFocused()
  await expect.poll(() => calls(page)).toEqual(['close'])
})

test('the confirm calls onConfirm once, and onClose not at all', async ({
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

test('refused, it is the alertdialog named by its title and described by its body, its only button Close, with focus on it', async ({
  page,
}) => {
  await show(page, { open: false, refused: true })
  await open(page)
  await expect(
    page.getByRole('alertdialog', { name: 'This panel can’t be deleted' }),
  ).toBeVisible()
  await expect(dialog(page)).toHaveAccessibleDescription(
    'Terms It stops collecting responses, and cannot reopen.',
  )
  await expect(dialog(page).getByRole('button')).toHaveText(['Close'])
  await expect(page.getByRole('button', { name: 'Close' })).toBeFocused()
})

test('refused, Close calls onClose once and returns focus to the opener', async ({
  page,
}) => {
  await show(page, { open: false, refused: true })
  await open(page)
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(dialog(page)).toBeHidden()
  await expect(page.locator('#opener')).toBeFocused()
  await expect.poll(() => calls(page)).toEqual(['close'])
})

test('refused, Escape calls onClose once and returns focus to the opener', async ({
  page,
}) => {
  await show(page, { open: false, refused: true })
  await open(page)
  await expect(page.getByRole('button', { name: 'Close' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  await expect(page.locator('#opener')).toBeFocused()
  await expect.poll(() => calls(page)).toEqual(['close'])
})

for (const scheme of ['light', 'dark'] as const)
  for (const form of ['', ', danger', ', refused'])
    test(`it passes axe open in ${scheme}${form}`, async ({ page }) => {
      const danger = form === ', danger'
      const refused = form === ', refused'
      await page.evaluate(
        (s) => document.documentElement.classList.add(s),
        scheme,
      )
      await show(page, { open: true, danger, refused })
      await expect(dialog(page)).toBeVisible()
      await faded(page)
      if (runsAxe(page))
        expect(
          (await new AxeBuilder({ page }).withTags(wcagTags).analyze())
            .violations,
        ).toEqual([])
      await page.setViewportSize({ width: 375, height: 812 })
      expect(
        await sideways(page),
        'the page scrolls sideways at 375px',
      ).toBeLessThanOrEqual(0)
    })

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

  test('the catalogue’s refusal has Close as its only button, and Enter returns focus to the step', async ({
    page,
  }) => {
    await page.goto('/confirm-dialog/')
    const step = page
      .locator('#refused')
      .getByRole('button', { name: 'Delete panel' })
    const refusal = page.getByRole('alertdialog', {
      name: "This panel can't be deleted",
    })
    // Until the island hydrates the press does nothing, so press again.
    await expect(async () => {
      await step.focus()
      await page.keyboard.press('Enter')
      await expect(refusal).toBeVisible({ timeout: 500 })
    }).toPass()
    await expect(refusal.getByRole('button')).toHaveCount(1)
    const close = refusal.getByRole('button', { name: 'Close' })
    await expect(close).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(refusal).toBeHidden()
    await expect(step).toBeFocused()
  })
})

test('it is at most 480px wide and fits a short body', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await show(page, { open: true })
  const box = (await dialog(page).boundingBox())!
  expect(box.width).toBeLessThanOrEqual(480)
  expect(box.width).toBeGreaterThan(300)
  expect(box.height).toBeLessThan(300)
})

test('its backdrop is the scrim, blurred by 6px', async ({ page }) => {
  await show(page, { open: true })
  expect(
    await dialog(page).evaluate(
      (el) => getComputedStyle(el, '::backdrop').backdropFilter,
    ),
  ).toBe('blur(6px)')
})
