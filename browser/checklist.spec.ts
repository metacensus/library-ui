import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectSaidInWords } from './rules/words'
import { expectChoiceOnFirstLine, expectDrawnChoice } from './rules/choice'
import { expectFadeOnly, slow, stops } from './rules/motion'

const steps = [
  { label: 'Draft the codebook', done: true },
  { label: 'Field the survey', done: false },
]

/** Mounts the steps read-only and, with `togglable`, again as checkboxes
 *  whose `onToggle` is logged to `window.calls` and copied back. */
const mount = (page: Page, togglable: boolean) =>
  page.evaluate(
    ({ steps, togglable }) => {
      const { ui, h, mount } = window.harness
      window.calls = []
      const render = (items: typeof steps) =>
        mount(
          h(
            'main',
            null,
            h('h1', null, 'Steps'),
            h(ui.Checklist, { items: steps, 'aria-label': 'Read-only' }),
            h('a', { href: '#' }, 'Between'),
            togglable &&
              h(ui.Checklist, {
                items,
                'aria-label': 'Togglable',
                onToggle: (index: number, done: boolean) => {
                  window.calls.push([index, done])
                  void render(
                    items.map((item, i) =>
                      i === index ? { ...item, done } : item,
                    ),
                  )
                },
              }),
          ),
        )
      return render(steps)
    },
    { steps, togglable },
  )

const box = (page: Page, name: string) => page.getByRole('checkbox', { name })
const calls = (page: Page) => page.evaluate(() => window.calls)

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('read-only, a screen reader hears each item’s state, and Tab passes it by', async ({
  page,
  browserName,
}) => {
  await mount(page, false)
  await expect(page.getByRole('list', { name: 'Read-only' }))
    .toMatchAriaSnapshot(`
      - list "Read-only":
        - listitem: "Done: Draft the codebook"
        - listitem: "Not done: Field the survey"
    `)
  // WebKit tabs to controls only with Alt.
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  await expect(page.getByRole('link', { name: 'Between' })).toBeFocused()
})

test('togglable, Tab reaches each checkbox, Space and a click on its label toggle it', async ({
  page,
  browserName,
}) => {
  await mount(page, true)
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.getByRole('link', { name: 'Between' }).focus()
  await page.keyboard.press(tab)
  await expect(box(page, 'Draft the codebook')).toBeFocused()
  await expect(box(page, 'Draft the codebook')).toBeChecked()
  await page.keyboard.press('Space')
  await expect(box(page, 'Draft the codebook')).not.toBeChecked()
  expect(await calls(page)).toEqual([[0, false]])
  await page.keyboard.press(tab)
  await expect(box(page, 'Field the survey')).toBeFocused()
  await page.getByText('Field the survey').last().click()
  await expect(box(page, 'Field the survey')).toBeChecked()
  expect(await calls(page)).toEqual([
    [0, false],
    [1, true],
  ])
})

test('the togglable checkboxes are drawn, on their label’s line, checked or not', async ({
  page,
}) => {
  await mount(page, true)
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await expectDrawnChoice(box(page, 'Draft the codebook'), 'checked', scheme)
    await expectDrawnChoice(box(page, 'Field the survey'), 'unchecked', scheme)
  }
  await expectChoiceOnFirstLine(box(page, 'Draft the codebook'))
})

test(
  'axe finds nothing in light or dark, in either mode',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await mount(page, true)
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    }
  },
)

test('each item says done or not done in words, not by its mark alone', async ({
  page,
}) => {
  await mount(page, false)
  const items = page
    .getByRole('list', { name: 'Read-only' })
    .getByRole('listitem')
  await expectSaidInWords(items.nth(0), ['Done', 'Draft the codebook'])
  await expect(expectSaidInWords(items.nth(0), 'Not done')).rejects.toThrow(
    /said in words/,
  )
  await expectSaidInWords(items.nth(1), ['Not done', 'Field the survey'])
  await expect(expectSaidInWords(items.nth(1), 'Done')).rejects.toThrow(
    /said in words/,
  )
})

const remaining = [
  { label: 'Draft the codebook', done: true, href: '#codebook' },
  {
    label: 'Weight the responses',
    done: false,
    href: '#weights',
    detail: 'Needs the census totals.',
  },
  { label: 'Publish', done: false },
]

test('the progress says how many are done, in words and as a meter, under its label', async ({
  page,
}) => {
  await page.evaluate((items) => {
    const { ui, h, mount } = window.harness
    return mount(h(ui.Checklist, { items, label: 'Before the release' }))
  }, remaining)
  await expect(page.locator('.mc-checklist-title')).toHaveText(
    'Before the release',
  )
  await expect(
    page.getByRole('meter', { name: 'Before the release' }),
  ).toHaveAttribute('aria-valuetext', '1 of 3 done')
  await expect(page.locator('.mc-checklist-progress .mc-odometer')).toHaveCount(
    2,
  )
})

test('a step not done keeps the ink and links to where it is done, with its detail under it; a done step turns secondary, unstruck, in its place', async ({
  page,
}) => {
  await page.evaluate((items) => {
    const { ui, h, mount } = window.harness
    return mount(h(ui.Checklist, { items }))
  }, remaining)
  const items = page.getByRole('listitem')
  await expect(items).toHaveCount(3)
  await expect(items.nth(0).getByRole('link')).toHaveCount(0)
  await expect(
    items.nth(1).getByRole('link', { name: 'Weight the responses' }),
  ).toHaveAttribute('href', '#weights')
  await expect(items.nth(1).locator('.mc-checklist-detail')).toHaveText(
    'Needs the census totals.',
  )
  const ink = (n: number) =>
    items.nth(n).evaluate((el) => {
      const s = getComputedStyle(el)
      return [s.color, s.textDecorationLine]
    })
  const [done, open] = [await ink(0), await ink(2)]
  expect(done[0]).not.toBe(open[0])
  expect(done[1]).toBe('none')
})

test('a toggled check blurs in, fades only under reduced motion, and lands at once after a key', async ({
  page,
}) => {
  await mount(page, true)
  const draft = box(page, 'Draft the codebook')
  await draft.click()
  await expect(draft).not.toBeChecked()
  await draft.click()
  await expect(draft).toHaveCSS('animation-name', 'mc-swap-blur-in')
  await stops(page, async () => {
    await draft.click()
    await expect(draft).not.toBeChecked()
    const undo = await slow(page, ':root')
    await draft.click()
    await expectFadeOnly(draft)
    await undo()
  })
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await draft.focus()
  await page.keyboard.press('Space')
  await expect(draft).not.toBeChecked()
  await page.keyboard.press('Space')
  // The form kit's own transitions on the box are its; the check's blur is
  // this one's, and runs for no time.
  await expect(draft).toHaveCSS('animation-name', 'mc-swap-blur-in')
  await expect(draft).toHaveCSS('animation-duration', '0s')
})
