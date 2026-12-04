import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { CompareField } from '@metacensus/library-ui'
import { fetchSample, savedFirst } from '../sampler/src/app/sample'

const NOTE =
  'Severe toxicity was 46% in carriers against 22% in non-carriers. Table 1 gives the counts.'

const FIELDS: CompareField[] = [
  {
    id: 'verdict',
    label: 'Verdict',
    kind: 'value',
    values: ['Supports', 'Qualifies'],
  },
  {
    id: 'level',
    label: 'Level of evidence',
    kind: 'value',
    values: ['1B', '1B'],
  },
  {
    id: 'note',
    label: 'Note',
    kind: 'text',
    values: [NOTE, `${NOTE} The cohort was not randomised.`],
  },
  {
    id: 'aim',
    label: 'Aim',
    kind: 'text',
    values: ['Count homes.', 'Map every road and river.'],
  },
  {
    id: 'passages',
    label: 'Linked passages',
    kind: 'list',
    values: [
      ['Abstract', 'Table 1'],
      ['Abstract', 'Discussion'],
    ],
  },
]
const DIFFERING = ['Verdict', 'Note', 'Aim', 'Linked passages']

/** Mounts Compare in a `width`-wide main after a link, re-mounting it with
 *  each value its `onChange` reports, which it logs to `window.calls`. */
const mount = (page: Page, props: object = {}, width = '48rem') =>
  page.evaluate(
    ({ fields, props, width }) => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      const render = (value: Record<string, 'a' | 'b'>): Promise<void> =>
        mount(
          h(
            'main',
            { style: { maxWidth: width } },
            h('h1', null, 'Compare'),
            h('a', { href: '#' }, 'Before'),
            h(ui.Compare, {
              versions: [
                { name: 'Reviewer A', pick: 'A’s' },
                { name: 'Reviewer B', pick: 'B’s' },
              ],
              fields,
              value,
              onChange: (next) => {
                calls.push([next])
                void render(next)
              },
              level: 2,
              keepAll: ['Keep all A’s', 'Take all B’s'],
              ...props,
            }),
          ),
        )
      return render({})
    },
    { fields: FIELDS, props, width },
  )

const field = (page: Page, label: string) =>
  page.getByRole('group', { name: label, exact: true })
const box = async (page: Page, label: string, selector: string) =>
  Promise.all(
    (await field(page, label).locator(selector).all()).map(
      async (part) => (await part.boundingBox())!,
    ),
  )
const status = (page: Page) => page.getByRole('status')
const calls = (page: Page) => page.evaluate(() => window.calls)

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
})

test('from 40rem of its width each differing field shows its versions in a row under their names, a little-changed text inline and a value unmarked', async ({
  page,
}) => {
  await mount(page)
  const head = await Promise.all(
    (await page.locator('.mc-compare-head > span').all()).map(async (name) => [
      await name.textContent(),
      (await name.boundingBox())!,
    ]),
  )
  expect(head.map(([name]) => name)).toEqual(['Reviewer A', 'Reviewer B'])
  for (const label of ['Verdict', 'Aim', 'Linked passages']) {
    const [a, b] = await box(page, label, '.mc-compare-version')
    expect(b!.y, label).toBe(a!.y)
    expect(b!.x, label).toBeGreaterThan(a!.x + a!.width)
    for (const [i, side] of [a!, b!].entries()) {
      const [, name] = head[i] as [string, { x: number; y: number }]
      expect(side.x, label).toBe(name.x)
      expect(side.y, label).toBeGreaterThan(name.y)
    }
    await expect(
      field(page, label).locator('.mc-compare-name').first(),
    ).toHaveCSS('position', 'absolute')
  }
  await expect(
    field(page, 'Verdict').locator('.mc-compare-version'),
  ).toHaveText(['Reviewer ASupports', 'Reviewer BQualifies'])
  await expect(field(page, 'Verdict').locator('del, ins')).toHaveCount(0)
  const [inline] = await box(page, 'Note', '.mc-compare-inline')
  const [a, b] = await box(page, 'Verdict', '.mc-compare-version')
  expect(inline!.x).toBe(a!.x)
  expect(inline!.x + inline!.width).toBeCloseTo(b!.x + b!.width, 0)
  await expect(field(page, 'Note').locator('ins')).toHaveText(
    'only in Reviewer B: The cohort was not randomised.',
  )
  await expect(field(page, 'Note').locator('.mc-compare-version')).toHaveCount(
    0,
  )
})

test('below 40rem each field stacks, each version under its name, and at 375px nothing scrolls sideways', async ({
  page,
}) => {
  await mount(page, {}, '30rem')
  await expect(page.locator('.mc-compare-head')).toBeHidden()
  for (const label of ['Verdict', 'Aim', 'Linked passages']) {
    const [a, b] = await box(page, label, '.mc-compare-version')
    expect(b!.y, label).toBeGreaterThanOrEqual(a!.y + a!.height)
    const names = field(page, label).locator('.mc-compare-name')
    await expect(names).toHaveText(['Reviewer A', 'Reviewer B'])
    await expect(names.first()).toHaveCSS('position', 'static')
  }
  await page.setViewportSize({ width: 375, height: 800 })
  await mount(page, {}, 'none')
  await page.locator('summary').click()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})

test('the matching fields fold into one Card titled by their count, and with nothing differing Compare says so and lists every field', async ({
  page,
}) => {
  await mount(page)
  await expect(page.locator('details')).not.toHaveAttribute('open')
  await expect(
    page.getByRole('heading', { level: 2, name: '1 field matches' }),
  ).toBeVisible()
  await expect(page.locator('.mc-card-folded')).toHaveText('Level of evidence')
  await mount(page, {
    fields: [
      FIELDS[1],
      { id: 'n', label: 'Cohort', kind: 'value', values: ['12', '12'] },
    ],
  })
  await expect(page.locator('.mc-compare-field')).toHaveCount(0)
  await expect(
    page.getByRole('heading', { level: 2, name: '2 fields match' }),
  ).toBeVisible()
  await expect(page.locator('.mc-card-folded')).toHaveText(
    'Level of evidence, Cohort',
  )
  await expect(status(page)).toHaveText('Nothing differs')
})

test('Tab reaches each field’s choice in order, arrows choose, and its chip and the count follow', async ({
  page,
  browserName,
}) => {
  await mount(page)
  for (const label of DIFFERING) {
    await expect(
      page.getByRole('heading', { level: 2, name: label, exact: true }),
    ).toBeVisible()
    await expect(field(page, label).locator('.mc-status-chip')).toHaveText(
      'Differs',
    )
  }
  await expect(status(page)).toHaveText('0 of 4 differences resolved')
  await page.getByRole('button', { name: 'Take all B’s' }).focus()
  // WebKit tabs to controls only with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  for (const label of DIFFERING) {
    await page.keyboard.press(tab)
    const keep = page.getByRole('group', { name: `Keep for ${label}` })
    await expect(keep.getByRole('radio', { name: 'A’s' })).toBeFocused()
    await expect(keep.getByRole('radio', { checked: true })).toHaveCount(0)
  }
  await page
    .getByRole('group', { name: 'Keep for Verdict' })
    .getByRole('radio', { name: 'A’s' })
    .focus()
  await page.keyboard.press('ArrowRight')
  expect(await calls(page)).toEqual([[{ verdict: 'b' }]])
  const chip = field(page, 'Verdict').locator('.mc-status-chip')
  await expect(chip).toHaveText('Resolved')
  await expect(chip).toHaveClass(/mc-status-chip-positive/)
  await expect(status(page)).toHaveText('1 of 4 differences resolved')
})

test('keepAll keeps one version of every differing field, and shows only for two or more', async ({
  page,
}) => {
  await mount(page)
  await page.getByRole('button', { name: 'Keep all A’s' }).click()
  expect(await calls(page)).toEqual([
    [{ verdict: 'a', note: 'a', aim: 'a', passages: 'a' }],
  ])
  await expect(status(page)).toHaveText('All 4 differences resolved')
  await expect(page.locator('.mc-status-line')).toHaveClass(
    /mc-status-line-done/,
  )
  await mount(page, { fields: FIELDS.slice(0, 2) })
  await expect(
    page.getByRole('button', { name: /^(Keep|Take) all/ }),
  ).toHaveCount(0)
})

for (const width of ['48rem', '30rem'])
  test(`axe finds nothing ${width} wide, the fold open, in light or dark`, async ({
    page,
  }) => {
    await mount(page, { value: { verdict: 'b' } }, width)
    await page.locator('summary').click()
    await expect(page.locator('details')).toHaveAttribute('open')
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(violations, scheme).toEqual([])
    }
  })

test.describe('Survey desk', () => {
  test.use({
    baseURL: `http://localhost:${Number(process.env.HARNESS_PORT ?? 5919) + 2}`,
  })

  /** Opens s-1's details, the sample's other steward having saved them first. */
  const edit = async (page: Page) => {
    await page.goto('/apps/survey-desk/#/surveys/s-1')
    await page.getByRole('tab', { name: 'Edit details' }).click()
  }
  /** Runs axe over the page in light and dark. */
  const axe = async (page: Page) => {
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(violations, scheme).toEqual([])
    }
  }
  const save = (page: Page) =>
    page.getByRole('button', { name: 'Save', exact: true }).click()
  const said = (page: Page) => page.locator('.app-save [role="status"]')
  const alert = (page: Page) => page.locator('.app-save [role="alert"]')

  test('a refused save opens Compare in place of the form, yours first and its heading focused, holds until each field is kept, then is done; axe finds nothing on the way', async ({
    page,
  }) => {
    await edit(page)
    const note = page.getByRole('textbox', { name: 'Note' })
    await note.fill(`${await note.inputValue()} Edited.`)
    await save(page)
    await expect(alert(page)).toHaveText(
      'Not saved: Blair Sample 2 saved this survey at 10:41. Your edits are still here.',
    )
    await axe(page)
    await page.getByRole('button', { name: 'Compare with theirs' }).click()
    await expect(
      page.getByRole('heading', { name: 'Your save was refused' }),
    ).toBeFocused()
    await expect(note).toHaveCount(0)
    await expect(page.locator('.mc-compare-head > span')).toHaveText([
      'Yours, not saved',
      'Blair Sample 2’s, saved at 10:41',
    ])
    await axe(page)
    await save(page)
    await expect(alert(page)).toHaveText(
      'Not saved: keep a version of each field first. 2 still differ.',
    )
    await expect(
      page.getByRole('button', { name: 'Compare with theirs' }),
    ).toHaveCount(0)
    await page.getByRole('button', { name: 'Keep all mine' }).click()
    await save(page)
    await expect(said(page)).toHaveText('Saved.')
    await expect(page.locator('.app-save .mc-status-line')).toHaveClass(
      /mc-status-line-done/,
    )
    await expect(note).toHaveValue(/ Edited\.$/)
  })

  test('a refused save with nothing differing saves without opening Compare', async ({
    page,
  }) => {
    const { surveys } = await fetchSample()
    const theirs = savedFirst(surveys[0]!).survey
    await edit(page)
    await page
      .getByRole('combobox', { name: 'Licence' })
      .selectOption(theirs.licence)
    await page.getByRole('textbox', { name: 'Note' }).fill(theirs.note)
    await save(page)
    await expect(said(page)).toHaveText('Saved.')
    await expect(alert(page)).toHaveText('')
    await expect(page.locator('.mc-compare')).toHaveCount(0)
  })
})
