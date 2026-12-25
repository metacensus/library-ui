import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectFloats } from './rules/floats'

type Toasts = ReturnType<Window['harness']['ui']['useToast']>
type Input = Parameters<Toasts['show']>[0]

declare global {
  interface Window {
    /** The mounted provider's `useToast()`. */
    toast: Toasts
  }
}

/** Mounts a ToastProvider round a Before and an Elsewhere button, keeping its `useToast()` on
 *  `window.toast`, and resolves once React commits it. */
const mount = (page: Page, props: Record<string, string> = {}) =>
  page.evaluate((props) => {
    const { ui, h, mount } = window.harness
    window.calls = []
    document.body.style.background = 'var(--mc-ground)'
    document.body.style.color = 'var(--mc-ink)'
    const Before = () => {
      window.toast = ui.useToast()
      return h(
        'p',
        null,
        h(ui.Button, { variant: 'secondary' }, 'Before'),
        h(ui.Button, { variant: 'secondary' }, 'Elsewhere'),
      )
    }
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Toast'),
        h(ui.ToastProvider, props, h(Before)),
      ),
    )
  }, props)

/** Lets React finish what it has scheduled, its render and then its effects:
 *  each runs on a message posted before the one awaited. */
const settle = (page: Page) =>
  page.evaluate(async () => {
    for (let i = 0; i < 2; i++)
      await new Promise((resolve) => {
        const channel = new MessageChannel()
        channel.port1.onmessage = resolve
        channel.port2.postMessage(null)
      })
  })

/** Shows a toast, one whose action is `true` with an action logging its
 *  title, or `'elsewhere'` one that also focuses Elsewhere, and resolves with its id once it is shown and its timer set. */
async function show(
  page: Page,
  input: Omit<Input, 'action'> & { action?: true | 'elsewhere' },
) {
  const id = await page.evaluate(
    ({ action, ...input }) =>
      window.toast.show({
        ...input,
        action: action && {
          label: 'Undo',
          onAction: () => {
            window.calls.push([input.title])
            if (action === 'elsewhere')
              document
                .querySelector<HTMLElement>('main p button:last-child')!
                .focus()
          },
        },
      }),
    input,
  )
  await expect(page.locator(`[data-toast="${id}"] .mc-toast-title`)).toHaveText(
    input.title,
  )
  await settle(page)
  return id
}

/** Loads the harness with its clock stopped, so only `runFor` moves it: a
 *  slow runner's own time would otherwise count against a toast. */
async function stopClock(page: Page) {
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(1_000)
  await page.goto('/')
}

const region = (page: Page, name = 'Notifications') =>
  page.getByRole('region', { name })
const toasts = (page: Page) => page.locator('.mc-toast-title')
const before = (page: Page) => page.getByRole('button', { name: 'Before' })
const elsewhere = (page: Page) =>
  page.getByRole('button', { name: 'Elsewhere' })

test('a toast shows in a region portalled into the body, is said once by a status the list sits outside, and leaves focus alone', async ({
  page,
}) => {
  await page.goto('/')
  await mount(page)
  await before(page).focus()
  const id = await show(page, { title: 'Export started', body: 'Writing.' })
  await expect(toasts(page)).toHaveText(['Export started'])
  expect(
    await region(page).evaluate((el) => el.parentElement === document.body),
  ).toBe(true)
  const status = region(page).getByRole('status')
  await expect(status).toHaveText('Export started Writing.')
  await expect(status.locator('li')).toHaveCount(0)
  await expect(before(page)).toBeFocused()

  await show(page, { id, title: 'Export ready', tone: 'done' })
  await expect(toasts(page)).toHaveText(['Export ready'])
  await expect(status.locator('span')).toHaveCount(1)
  await expect(status).toHaveText('Export ready')
  await expect(before(page)).toBeFocused()

  await page.evaluate((id) => window.toast.dismiss(id), id)
  await expect(toasts(page)).toHaveCount(0)
})

test('label names the region and dismissLabel the IconButton that dismisses, drawing CloseIcon, its Tooltip on focus and hover', async ({
  page,
}) => {
  await page.goto('/')
  await mount(page, { label: 'Alerts', dismissLabel: 'Close' })
  await show(page, { title: 'Saved' })
  const dismiss = region(page, 'Alerts').getByRole('button', { name: 'Close' })
  await expect(dismiss).toHaveClass(/mc-icon-button/)
  await expect(dismiss.locator('svg')).toHaveCount(1)
  await dismiss.focus()
  await expect(page.locator('.mc-tooltip')).toHaveText('Close')
  await dismiss.blur()
  await expect(page.locator('.mc-tooltip')).toBeHidden()
  // React Aria counts a hover once the pointer has moved on the page.
  await page.mouse.move(1, 1)
  await dismiss.hover()
  await expect(page.locator('.mc-tooltip')).toHaveText('Close')
  await dismiss.click()
  await expect(toasts(page)).toHaveCount(0)
})

test.describe('under the clock', () => {
  test.beforeEach(async ({ page }) => {
    await stopClock(page)
    await mount(page)
  })

  test('a toast without an action is gone 6 s after it is shown', async ({
    page,
  }) => {
    await show(page, { title: 'Saved' })
    await page.clock.runFor(5_900)
    await settle(page)
    await expect(toasts(page)).toHaveCount(1)
    await page.clock.runFor(100)
    await expect(toasts(page)).toHaveCount(0)
  })

  test('it stays while the pointer is over the region, and its time runs on once the pointer leaves', async ({
    page,
  }) => {
    await show(page, { title: 'Saved' })
    await page.clock.runFor(3_000)
    await region(page).hover()
    await settle(page)
    await page.clock.runFor(10_000)
    await settle(page)
    await expect(toasts(page)).toHaveCount(1)
    await page.mouse.move(0, 0)
    await settle(page)
    await page.clock.runFor(2_900)
    await settle(page)
    await expect(toasts(page)).toHaveCount(1)
    await page.clock.runFor(200)
    await expect(toasts(page)).toHaveCount(0)
  })

  test('it stays while focus is inside the region', async ({ page }) => {
    await show(page, { title: 'Saved' })
    await page.getByRole('button', { name: 'Dismiss' }).focus()
    await settle(page)
    await page.clock.runFor(10_000)
    await settle(page)
    await expect(toasts(page)).toHaveCount(1)
    await before(page).focus()
    await settle(page)
    await page.clock.runFor(6_000)
    await expect(toasts(page)).toHaveCount(0)
  })

  test('it stays while the document is hidden', async ({ page }) => {
    const hide = (hidden: boolean) =>
      page.evaluate((hidden) => {
        Object.defineProperty(document, 'visibilityState', {
          configurable: true,
          get: () => (hidden ? 'hidden' : 'visible'),
        })
        document.dispatchEvent(new Event('visibilitychange'))
      }, hidden)
    await show(page, { title: 'Saved' })
    await hide(true)
    await settle(page)
    await page.clock.runFor(10_000)
    await settle(page)
    await expect(toasts(page)).toHaveCount(1)
    await hide(false)
    await settle(page)
    await page.clock.runFor(6_000)
    await expect(toasts(page)).toHaveCount(0)
  })

  test('a toast with an action stays until acted on, dismissed or replaced', async ({
    page,
  }) => {
    await show(page, { title: 'Archived', action: true })
    await show(page, { title: 'Moved', action: true })
    await show(page, { id: 'export', title: 'Export started', action: true })
    await page.clock.runFor(60_000)
    await settle(page)
    await expect(toasts(page)).toHaveText([
      'Archived',
      'Moved',
      'Export started',
    ])

    await page.getByRole('button', { name: 'Undo' }).first().click()
    expect(await page.evaluate(() => window.calls)).toEqual([['Archived']])
    await page.getByRole('button', { name: 'Dismiss' }).first().click()
    await expect(toasts(page)).toHaveText(['Export started'])

    await show(page, { id: 'export', title: 'Export ready' })
    await expect(toasts(page)).toHaveText(['Export ready'])
    await page.mouse.move(0, 0)
    await before(page).focus()
    await settle(page)
    await page.clock.runFor(6_000)
    await expect(toasts(page)).toHaveCount(0)
  })

  test('a fourth toast removes the oldest', async ({ page }) => {
    for (const title of ['One', 'Two', 'Three', 'Four'])
      await show(page, { title, action: true })
    await expect(toasts(page)).toHaveText(['Two', 'Three', 'Four'])
  })
})

test('a toast that leaves fades out in its place, inert and unlisted, then is gone', async ({
  page,
}) => {
  await page.goto('/')
  await mount(page)
  await page.addStyleTag({
    content: '.mc-toast[data-exiting] { animation-duration: 30s !important }',
  })
  for (const title of ['One', 'Two']) await show(page, { title, action: true })
  await page
    .locator('[data-toast]', { hasText: 'One' })
    .getByRole('button', { name: 'Dismiss' })
    .click()
  const gone = page.locator('.mc-toast[data-exiting]')
  await expect(gone).toContainText('One')
  await expect(gone).toHaveAttribute('inert', '')
  await expect(gone).toHaveAttribute('aria-hidden', 'true')
  await expect(gone).not.toHaveAttribute('data-toast')
  expect(await gone.evaluate((el) => getComputedStyle(el).animationName)).toBe(
    'mc-toast-out',
  )
  await expect(page.locator('.mc-toast')).toHaveText([/One/, /Two/])
  await expect(page.locator('[data-toast]')).toHaveText([/Two/])
  await gone.evaluate((el) => el.getAnimations().forEach((a) => a.finish()))
  await expect(gone).toHaveCount(0)
  await expect(toasts(page)).toHaveText(['Two'])
})

test('when a focused toast leaves, focus moves to the toast after it, else to what was focused before the region', async ({
  page,
  browserName,
}) => {
  const key = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  const tab = async (times: number) => {
    for (let i = 0; i < times; i++) await page.keyboard.press(key)
  }
  const toast = (title: string) => page.locator('.mc-toast', { hasText: title })
  const dismiss = (title: string) =>
    toast(title).getByRole('button', { name: 'Dismiss' })
  await page.goto('/')
  await mount(page)
  for (const title of ['One', 'Two', 'Three'])
    await show(page, { title, action: true })
  await elsewhere(page).focus()
  await tab(2)
  await expect(dismiss('One')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(toast('Two')).toBeFocused()
  await tab(4)
  await expect(dismiss('Three')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(toasts(page)).toHaveText(['Two'])
  await expect(elsewhere(page)).toBeFocused()
})

for (const scheme of ['light', 'dark'] as const)
  test(`a toast of each tone floats on the float tokens with no accessibility violations, its dismiss's tooltip shown or not, in ${scheme}`, async ({
    page,
  }) => {
    await page.goto('/')
    await page.emulateMedia({ colorScheme: scheme })
    await mount(page)
    for (const tone of ['info', 'done', 'failed'] as const)
      await show(page, {
        title: `An ${tone} toast`,
        body: 'What happened.',
        tone,
        action: true,
      })
    await expect(toasts(page)).toHaveCount(3)
    await expect(page.locator('.mc-toast svg')).toHaveCount(5)
    for (const toast of await page.locator('.mc-toast').all())
      await expectFloats(toast, scheme)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.getByRole('button', { name: 'Dismiss' }).first().focus()
    await expect(page.locator('.mc-tooltip')).toHaveText('Dismiss')
    await expect(page.locator('.mc-tooltip')).not.toHaveAttribute(
      'data-entering',
    )
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  })

test('an action that moves focus elsewhere keeps it there', async ({
  page,
}) => {
  await page.goto('/')
  await mount(page)
  await show(page, { title: 'Archived', action: 'elsewhere' })
  await show(page, { title: 'Moved', action: true })
  await page.getByRole('button', { name: 'Undo' }).first().focus()
  await page.keyboard.press('Enter')
  await expect(toasts(page)).toHaveText(['Moved'])
  await expect(elsewhere(page)).toBeFocused()
})

test('replacing a toast whose focused control goes focuses that toast, and its timer runs once focus leaves', async ({
  page,
}) => {
  await stopClock(page)
  await mount(page)
  const id = await show(page, { title: 'Export started', action: true })
  await page.getByRole('button', { name: 'Undo' }).focus()
  await show(page, { id, title: 'Export ready' })
  await expect(page.locator(`[data-toast="${id}"]`)).toBeFocused()
  await before(page).focus()
  await settle(page)
  await page.clock.runFor(6_000)
  await expect(toasts(page)).toHaveCount(0)
})

test('when the focused toast is the oldest, dropped by a fourth, focus moves to the toast after it', async ({
  page,
}) => {
  await page.goto('/')
  await mount(page)
  for (const title of ['One', 'Two', 'Three'])
    await show(page, { title, action: true })
  await page.getByRole('button', { name: 'Undo' }).first().focus()
  await show(page, { title: 'Four', action: true })
  await expect(toasts(page)).toHaveText(['Two', 'Three', 'Four'])
  await expect(page.locator('.mc-toast', { hasText: 'Two' })).toBeFocused()
})

test('the status region empties once the toast it says leaves', async ({
  page,
}) => {
  await page.goto('/')
  await mount(page)
  const first = await show(page, { title: 'First', action: true })
  const second = await show(page, { title: 'Second', action: true })
  const status = region(page).getByRole('status')
  await page.evaluate((id) => window.toast.dismiss(id), first)
  await expect(status).toHaveText('Second')
  await page.evaluate((id) => window.toast.dismiss(id), second)
  await expect(status).toHaveText('')
})
