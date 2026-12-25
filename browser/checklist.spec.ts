import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectSaidInWords } from './rules/words'
import { expectChoiceOnFirstLine, expectDrawnChoice } from './rules/choice'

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
