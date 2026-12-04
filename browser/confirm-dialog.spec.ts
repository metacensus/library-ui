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
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    })

const notBody = (page: Page) =>
  expect
    .poll(() => page.evaluate(() => document.activeElement?.tagName))
    .not.toBe('BODY')

test.describe('in the sampler', () => {
  test.use({
    baseURL: `http://localhost:${Number(process.env.HARNESS_PORT ?? 5919) + 2}`,
  })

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

  for (const [route, listed] of [
    ['fielding', false],
    ['', true],
  ] as const)
    test(`Survey desk’s step leaves focus off the body after the confirm, listing ${route || 'all'}`, async ({
      page,
    }) => {
      await page.goto(`/apps/survey-desk/#/surveys/${route}`)
      const close = page.getByRole('button', { name: /^Close /i }).first()
      // Until the island hydrates the press does nothing, so press again.
      await expect(async () => {
        await close.focus()
        await page.keyboard.press('Enter')
        await expect(dialog(page)).toBeVisible({ timeout: 500 })
      }).toPass()
      // Enter on the confirm takes the step. (WebKit's Tab skips buttons.)
      await dialog(page).getByRole('button', { name: 'Close survey' }).focus()
      await page.keyboard.press('Enter')
      await expect(dialog(page)).toBeHidden()
      await notBody(page)
      if (listed) await expect(close).toBeFocused()
      else await expect(page.locator('#surveys-heading')).toBeFocused()
    })

  test('Survey desk leaves focus on the filter a reader changes after a step', async ({
    page,
  }) => {
    await page.goto('/apps/survey-desk/#/surveys/')
    const close = page.getByRole('button', { name: /^Close /i }).first()
    await expect(async () => {
      await close.focus()
      await page.keyboard.press('Enter')
      await expect(dialog(page)).toBeVisible({ timeout: 500 })
    }).toPass()
    await dialog(page).getByRole('button', { name: 'Close survey' }).focus()
    await page.keyboard.press('Enter')
    await expect(dialog(page)).toBeHidden()
    const fielding = page.getByRole('link', { name: 'Fielding', exact: true })
    await fielding.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#\/surveys\/fielding$/)
    await expect(fielding).toBeFocused()
  })
})
