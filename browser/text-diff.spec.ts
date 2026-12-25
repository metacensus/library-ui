import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectSaidInWords } from './rules/words'

const words = { removed: 'only in A', added: 'only in B' }

/** Mounts a TextDiff and a ListDiff inline, then the TextDiff again with its
 *  own words. */
const mount = (page: Page) =>
  page.evaluate((words) => {
    const { ui, h, mount } = window.harness
    const text = {
      before: 'Counts. The result is consistent with the guideline.',
      after: 'Counts by dose. The result is but the cohort was not randomised.',
    }
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Versions'),
        h('p', { id: 'text' }, h(ui.TextDiff, text)),
        h('p', { id: 'words' }, h(ui.TextDiff, { ...text, words })),
        h(ui.ListDiff, {
          'aria-label': 'Covariates',
          before: ['Age', 'Sex', 'Dose'],
          after: ['Dose', 'Weight', 'Sex'],
        }),
      ),
    )
  }, words)

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await mount(page)
})

test('every mark says in words what only one version holds', async ({
  page,
}) => {
  const marks = page.locator('del, ins')
  await expect(marks).toHaveCount(8)
  for (const mark of await page.locator('#text del, ul del').all())
    await expectSaidInWords(mark, 'removed')
  for (const mark of await page.locator('#text ins, ul ins').all())
    await expectSaidInWords(mark, 'added')
  for (const mark of await page.locator('#words del').all())
    await expectSaidInWords(mark, words.removed)
  for (const mark of await page.locator('#words ins').all())
    await expectSaidInWords(mark, words.added)
  await expect(page.locator('#text ins').first()).toHaveText('added: by dose')
})

test('a removal is struck through and an addition underlined, also in forced colours', async ({
  page,
  browserName,
}) => {
  const lines = async () => {
    for (const [selector, line] of [
      ['del', 'line-through'],
      ['ins', 'underline'],
    ] as const) {
      for (const mark of await page.locator(selector).all())
        await expect(mark).toHaveCSS('text-decoration-line', line)
    }
  }
  await lines()
  if (browserName !== 'chromium') return
  await page.emulateMedia({ forcedColors: 'active' })
  await lines()
})

test('ListDiff marks no item both lists hold, whatever its place, and leads each mark with a hidden icon', async ({
  page,
}) => {
  const items = page.getByRole('list', { name: 'Covariates' }).locator('li')
  await expect(items).toHaveText([
    'removed: Age',
    'Dose',
    'added: Weight',
    'Sex',
  ])
  for (const item of await items.all()) {
    const marked = (await item.locator('del, ins').count()) > 0
    await expect(item.locator('svg')).toHaveCount(marked ? 1 : 0)
    if (marked) {
      await expect(item.locator(':scope > svg:first-child')).toHaveAttribute(
        'aria-hidden',
        'true',
      )
    }
  }
})

test(
  'axe finds nothing in light or dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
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
