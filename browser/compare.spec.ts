import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { CompareField } from '@metacensus/library-ui'
import { expectLeading } from './rules/leading'
import { expectFadeOnly, expectInstant, landed, stops } from './rules/motion'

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
  page.getByRole('radiogroup', { name: label, exact: true })
const box = async (page: Page, label: string, selector: string) =>
  Promise.all(
    (await field(page, label).locator(selector).all()).map(
      async (part) => (await part.boundingBox())!,
    ),
  )
const status = (page: Page) => page.getByRole('status')
const calls = (page: Page) => page.evaluate(() => window.calls)

/** Stretches the kit's enter and exit, so a check made under load still finds
 *  the animation running. */
const slow = (page: Page) =>
  page.evaluate(() => {
    for (const name of ['--mc-duration-enter', '--mc-duration-exit'])
      document.documentElement.style.setProperty(name, '5s')
  })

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

test('each field’s label is set at the heading leading', async ({ page }) => {
  await mount(page)
  await expectLeading(page.locator('.mc-compare-label'), 'heading')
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

test('each differing field is one radio group, one Tab stop whose arrows keep a version at once, its bar and check following', async ({
  page,
  browserName,
}) => {
  await mount(page)
  for (const label of DIFFERING) {
    await expect(
      page.getByRole('heading', { level: 2, name: label, exact: true }),
    ).toBeVisible()
    await expect(field(page, label).getByRole('radio')).toHaveCount(2)
    await expect(field(page, label).locator('.mc-compare-said')).toHaveText(
      'Differs',
    )
    await expect(field(page, label)).toHaveCSS(
      'border-inline-start-width',
      '3px',
    )
  }
  await expect(page.locator('.mc-status-chip')).toHaveCount(0)
  await expect(status(page)).toHaveText('0 of 4 differences resolved')
  await page.getByRole('button', { name: 'Take all B’s' }).focus()
  // WebKit tabs to controls only with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  for (const label of DIFFERING) {
    await page.keyboard.press(tab)
    await expect(
      field(page, label).getByRole('radio', { name: 'A’s' }),
    ).toBeFocused()
    await expect(
      field(page, label).getByRole('radio', { checked: true }),
    ).toHaveCount(0)
  }
  await field(page, 'Verdict').getByRole('radio', { name: 'A’s' }).focus()
  await page.keyboard.press('ArrowRight')
  expect(await calls(page)).toEqual([[{ verdict: 'b' }]])
  const verdict = field(page, 'Verdict')
  await expect(verdict.getByRole('radio', { name: 'B’s' })).toBeChecked()
  await expect(verdict).toHaveAttribute('data-kept', 'b')
  await expect(verdict.locator('.mc-compare-said')).toHaveText('Resolved')
  await expect(verdict.locator('.mc-compare-resolved')).toBeVisible()
  const kept = verdict.locator('[data-compare-kept]')
  await expect(kept).toHaveText('Reviewer BQualifies')
  await expect(kept.locator('.mc-compare-check svg')).toBeVisible()
  const [keptInk, otherInk, secondary] = await verdict.evaluate((el) => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--mc-ink-secondary)'
    el.append(probe)
    const said = [
      getComputedStyle(el.querySelector('[data-compare-kept]')!).color,
      getComputedStyle(
        el.querySelector('.mc-compare-version:not([data-compare-kept])')!,
      ).color,
      getComputedStyle(probe).color,
    ]
    probe.remove()
    return said
  })
  expect(otherInk).toBe(secondary)
  expect(keptInk).not.toBe(secondary)
  await expect(status(page)).toHaveText('1 of 4 differences resolved')
  await expect(
    page.locator('.mc-compare-count .mc-visually-hidden'),
  ).toHaveText('1')
})

test('pressing a version keeps it, and a little-changed text keeps its inline line over a radio pill per version', async ({
  page,
}) => {
  await mount(page)
  await field(page, 'Aim').locator('.mc-compare-version').nth(1).click()
  expect(await calls(page)).toEqual([[{ aim: 'b' }]])
  await field(page, 'Note').locator('.mc-pill').first().click()
  expect((await calls(page)).at(-1)).toEqual([{ aim: 'b', note: 'a' }])
  await expect(
    field(page, 'Note').getByRole('radio', { name: 'A’s' }),
  ).toBeChecked()
  await expect(field(page, 'Note').locator('.mc-pill')).toHaveCount(2)
})

test('the progress row sticks to the top, counts what is resolved, and Next unresolved goes to the next field left', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 400 })
  await mount(page)
  const row = page.locator('.mc-compare-progress')
  await expect(row).toHaveCSS('position', 'sticky')
  await expect(
    row.getByRole('meter', { name: 'Differences resolved' }),
  ).toHaveAttribute('aria-valuenow', '0')
  await expect(row.locator('.mc-compare-count')).toContainText(
    'of 4 differences resolved',
  )
  await page.mouse.wheel(0, 600)
  await expect
    .poll(() => row.evaluate((el) => el.getBoundingClientRect().top))
    .toBe(0)
  await field(page, 'Verdict').getByRole('radio', { name: 'B’s' }).check()
  const next = row.getByRole('button', { name: 'Next unresolved' })
  await field(page, 'Verdict').getByRole('radio', { name: 'B’s' }).focus()
  await next.click()
  await expect(field(page, 'Note').getByRole('radio').first()).toBeFocused()
  await next.click()
  await expect(field(page, 'Aim').getByRole('radio').first()).toBeFocused()
  await expect(row.getByRole('meter')).toHaveAttribute('aria-valuenow', '1')
})

test('keepAll keeps one version of every differing field, and shows only for two or more; all resolved, the Meter turns positive and the line done', async ({
  page,
}) => {
  await mount(page)
  await expect(page.locator('.mc-meter')).toHaveClass(/mc-meter-progress/)
  await page.getByRole('button', { name: 'Keep all A’s' }).click()
  expect(await calls(page)).toEqual([
    [{ verdict: 'a', note: 'a', aim: 'a', passages: 'a' }],
  ])
  await expect(status(page)).toHaveText('All 4 differences resolved')
  await expect(page.locator('.mc-status-line')).toHaveClass(
    /mc-status-line-done/,
  )
  await expect(page.locator('.mc-status-line')).toHaveAttribute(
    'data-reached',
    '',
  )
  await expect(page.locator('.mc-meter')).toHaveClass(/mc-meter-positive/)
  await expect(
    page.getByRole('button', { name: 'Next unresolved' }),
  ).toHaveCount(0)
  await mount(page, { fields: FIELDS.slice(0, 2) })
  await expect(
    page.getByRole('button', { name: /^(Keep|Take) all/ }),
  ).toHaveCount(0)
})

test('the kept check and the closing check blur in, a fade under reduced motion and at once after a key', async ({
  page,
}) => {
  const fresh = async () => {
    await mount(page, { key: Math.random() })
    await mount(page)
    await slow(page)
  }
  await stops(page, async () => {
    await fresh()
    await field(page, 'Verdict').getByRole('radio', { name: 'A’s' }).check()
    await expectFadeOnly(
      field(page, 'Verdict').locator('[data-compare-kept] .mc-compare-check'),
    )
    await page.getByRole('button', { name: 'Keep all A’s' }).click()
    await expectFadeOnly(page.locator('.mc-compare > .mc-status-line'))
  })
  await fresh()
  await page.evaluate(() => (document.documentElement.dataset.mcInput = 'key'))
  await field(page, 'Verdict').getByRole('radio', { name: 'A’s' }).check()
  await expectInstant(field(page, 'Verdict').locator('.mc-compare-version'))
  await page.getByRole('button', { name: 'Keep all A’s' }).click()
  await expectInstant(page.locator('.mc-compare > .mc-status-line'))
  await page.evaluate(() => delete document.documentElement.dataset.mcInput)
})

for (const width of ['48rem', '30rem'])
  test(`axe finds nothing ${width} wide, the fold open, in light or dark`, async ({
    page,
  }) => {
    await mount(page, { value: { verdict: 'b' } }, width)
    await page.locator('summary').click()
    await expect(page.locator('details')).toHaveAttribute('open')
    // Read once the fold's content has risen in.
    await landed(page)
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(violations, scheme).toEqual([])
    }
  })
