import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { runsAxe } from './review-desk'
import { expectFloats } from './rules/floats'
import { expectFadeOnly, landed, slow, stops } from './rules/motion'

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

/** A toast's title as it reads now: not the copy a swap is fading out. */
const TITLE = '.mc-toast-words > :not(.mc-swap-out) > .mc-toast-title'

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
  await expect(page.locator(`[data-toast="${id}"] ${TITLE}`)).toHaveText(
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
const toasts = (page: Page) =>
  page.locator(`.mc-toast:not([data-leaving]) ${TITLE}`)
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

  await show(page, { id, title: 'Export ready', tone: 'positive' })
  await expect(toasts(page)).toHaveText(['Export ready'])
  await expect(page.locator('.mc-toast')).toHaveCount(1)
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

  test('a toast without an action is gone 4 s after it is shown, the least any toast stays', async ({
    page,
  }) => {
    await show(page, { title: 'Saved' })
    await page.clock.runFor(3_900)
    await settle(page)
    await expect(toasts(page)).toHaveCount(1)
    await page.clock.runFor(100)
    await expect(toasts(page)).toHaveCount(0)
  })

  test('a longer toast stays a second per three words of its title and body', async ({
    page,
  }) => {
    // 21 words: 7 s.
    await show(page, {
      title: 'Export ready',
      body: 'responses.csv holds every answer given so far, and the export page keeps it for a whole week from now.',
    })
    await page.clock.runFor(6_900)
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
    await page.clock.runFor(900)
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

    // The pointer spreads the stack before it reaches an older toast.
    await page.locator('.mc-toast').last().hover()
    await expect(page.locator('.mc-toasts')).toHaveAttribute('data-expanded')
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
    for (const tone of ['info', 'positive', 'problem'] as const)
      await show(page, {
        title: `An ${tone} toast`,
        body: 'What happened.',
        tone,
        action: true,
      })
    await expect(toasts(page)).toHaveCount(3)
    // Each tone's glyph, and each dismiss's close mark.
    await expect(page.locator('.mc-toast svg')).toHaveCount(6)
    await landed(page)
    for (const toast of await page.locator('.mc-toast').all())
      await expectFloats(toast, scheme)
    if (runsAxe(page))
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.getByRole('button', { name: 'Dismiss' }).first().focus()
    await expect(page.locator('.mc-tooltip')).toHaveText('Dismiss')
    await landed(page)
    if (runsAxe(page))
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

/** Each toast's box, oldest first, once every move has landed. */
const boxes = async (page: Page) => {
  await landed(page)
  return page.locator('.mc-toast').evaluateAll((els) =>
    els.map((el) => {
      const { top, bottom, width } = el.getBoundingClientRect()
      return { top, bottom, width }
    }),
  )
}

test('the toasts stack in one place, older ones just behind and smaller, and spread out while the pointer or focus is in the region', async ({
  page,
}) => {
  await page.goto('/')
  await mount(page)
  for (const title of ['One', 'Two', 'Three'])
    await show(page, { title, body: 'What happened.', action: true })
  const [one, two, three] = await boxes(page)
  expect(Math.round(three!.top - two!.top)).toBe(8)
  expect(Math.round(two!.top - one!.top)).toBe(8)
  expect(one!.width).toBeLessThan(two!.width)
  expect(two!.width).toBeLessThan(three!.width)
  const spread = async () => {
    const [a, b, c] = await boxes(page)
    expect(Math.round(c!.top - b!.bottom)).toBe(8)
    expect(Math.round(b!.top - a!.bottom)).toBe(8)
    expect(a!.width).toBe(c!.width)
  }
  await page.locator('.mc-toast').last().hover()
  await spread()
  await page.mouse.move(1, 1)
  await page.getByRole('button', { name: 'Undo' }).last().focus()
  await spread()
  await before(page).focus()
  const [, again] = await boxes(page)
  expect(Math.round(three!.top - again!.top)).toBe(8)
})

test('a second show with an id updates its toast in place, one toast throughout', async ({
  page,
}) => {
  await page.goto('/')
  await mount(page)
  const id = await show(page, { title: 'Export started', action: true })
  await show(page, {
    id,
    title: 'Export ready',
    tone: 'positive',
    action: true,
  })
  await expect(page.locator('.mc-toast')).toHaveCount(1)
  await expect(toasts(page)).toHaveText(['Export ready'])
  await expect(page.locator('.mc-toast')).toHaveClass(/mc-toast-positive/)
})

test('toast.promise shows busy while it runs, then its outcome in place, ending busy on a rejection', async ({
  page,
}) => {
  await page.goto('/')
  await mount(page)
  await page.evaluate(() => {
    const w = window as unknown as { fail: (reason: Error) => void }
    void window.toast
      .promise(
        new Promise((_, reject) => {
          w.fail = reject
        }),
        { busy: 'Exporting', done: 'Exported', failed: 'Export failed' },
      )
      // eslint-disable-next-line no-restricted-syntax -- the toast shows the failure
      .catch(() => {})
  })
  await expect(toasts(page)).toHaveText(['Exporting'])
  await expect(page.locator('.mc-toast')).toHaveClass(/mc-toast-busy/)
  await page.evaluate(() =>
    (window as unknown as { fail: (reason: Error) => void }).fail(
      new Error('Down'),
    ),
  )
  await expect(toasts(page)).toHaveText(['Export failed'])
  await expect(page.locator('.mc-toast')).toHaveCount(1)
  await expect(page.locator('.mc-toast')).toHaveClass(/mc-toast-problem/)
  await expect(page.locator('.mc-toast-spin')).toHaveCount(0)
})

test('a toast.promise settling inside `--mc-delay-wait` shows only its result; a longer one shows busy past the delay, held 500ms, then its result in place', async ({
  page,
}) => {
  /** Runs a promise settling after `ms`, and returns when, from its start,
   *  the busy toast and the result first showed. */
  const run = (ms: number) =>
    page.evaluate(async (ms) => {
      const start = performance.now()
      const at: { busy?: number; done?: number } = {}
      const observer = new MutationObserver(() => {
        if (at.busy === undefined && document.querySelector('.mc-toast-busy'))
          at.busy = performance.now() - start
        if (
          at.done === undefined &&
          document.querySelector('.mc-toast-positive')
        )
          at.done = performance.now() - start
      })
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class'],
      })
      await window.toast.promise(
        new Promise((resolve) => setTimeout(resolve, ms)),
        { busy: 'Saving', done: 'Saved', failed: 'Not saved' },
      )
      await new Promise((resolve) => setTimeout(resolve, 900))
      observer.disconnect()
      return at
    }, ms)
  await page.goto('/')
  await mount(page)
  const quick = await run(100)
  expect(quick.busy).toBeUndefined()
  expect(quick.done).toBeDefined()
  await expect(toasts(page)).toHaveText(['Saved'])
  await page.goto('/')
  await mount(page)
  const long = await run(400)
  expect(long.busy).toBeGreaterThanOrEqual(295)
  expect(long.done! - long.busy!).toBeGreaterThanOrEqual(495)
  await expect(page.locator('.mc-toast')).toHaveCount(1)
  await expect(toasts(page)).toHaveText(['Saved'])
})

test('a toast rises in from the edge; reduced motion leaves fades, and it leaves by fading', async ({
  page,
}) => {
  await page.goto('/')
  await mount(page)
  await stops(page, async () => {
    const undo = await slow(page, ':root')
    const id = await page.evaluate(() =>
      window.toast.show({
        title: 'Saved',
        action: { label: 'Undo', onAction() {} },
      }),
    )
    await expectFadeOnly(page.locator(`[data-toast="${id}"]`))
    await undo()
    await page.evaluate((id) => window.toast.dismiss(id), id)
    await expect(page.locator('.mc-toast')).toHaveCount(0)
  })
})
