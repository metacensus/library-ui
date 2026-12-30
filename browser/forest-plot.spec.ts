import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { sampler } from './origins'
import { expectSaidInWords } from './rules/words.js'

/** Compile-only: a plot needs its label, measure and studies; a row, its interval. */
export function typeChecks(ui: typeof window.harness.ui) {
  const study = { key: 'a', label: 'A', estimate: 1, low: 0.5, high: 2 }
  ui.ForestPlot({ label: 'L', measure: 'RR', studies: [study] })
  // @ts-expect-error a plot with no studies
  ui.ForestPlot({ label: 'L', measure: 'RR' })
  ui.ForestPlot({
    label: 'L',
    measure: 'RR',
    // @ts-expect-error a study with no interval
    studies: [{ key: 'a', label: 'A', estimate: 1, high: 2 }],
  })
}

type Row = {
  key: string
  label: string
  estimate: number
  low: number
  high: number
  weight?: number
}

const A: Row[] = [
  { key: 'a', label: 'Alpha', estimate: 0.6, low: 0.4, high: 0.9, weight: 0.4 },
  { key: 'b', label: 'Beta', estimate: 0.8, low: 0.5, high: 1.3, weight: 0.1 },
  { key: 'c', label: 'Gamma', estimate: 1.4, low: 0.9, high: 2.2, weight: 0.5 },
]
/** Plot B's one wide interval reaches past anything in A: alone, each plot would draw its own domain. */
const B: Row[] = [A[0]!, { ...A[2]!, high: 27 }].map((row) => ({
  ...row,
  estimate: row.estimate * 1.1,
}))
const POOLED = {
  key: 'pooled',
  label: 'Pooled',
  estimate: 0.9,
  low: 0.6,
  high: 1.3,
}

/** Waits until every plot has redrawn at its box's width, as the server drew it at another. */
const settled = (page: Page) =>
  expect
    .poll(() =>
      page.locator('figure').evaluateAll((all) =>
        all.every((f) => {
          const svg = f.querySelector('svg')!
          return svg.viewBox.baseVal.width === f.getBoundingClientRect().width
        }),
      ),
    )
    .toBe(true)

/** Plot A and plot B, side by side in boxes of one width, on one domain and one order. */
const mountPair = async (page: Page) => {
  await page.goto('/')
  await page.evaluate(
    ([a, b, pooled]) => {
      const { ui, h, mount } = window.harness
      const domain = ui.forestDomain({}, a!, b!, [pooled!])
      const order = ['a', 'b', 'c']
      const box = (children: unknown) =>
        h('div', { style: { flex: '1 1 0', minWidth: 0 } }, children as never)
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Forest'),
          h(
            'div',
            { style: { display: 'flex', gap: 24 } },
            box(
              h(ui.ForestPlot, {
                label: 'Plot A',
                measure: 'RR',
                level: 95,
                studies: a!,
                pooled: { ...pooled!, prediction: [0.4, 2] as const },
                domain,
                order,
              }),
            ),
            box(
              h(ui.ForestPlot, {
                label: 'Plot B',
                measure: 'RR',
                studies: b!,
                domain,
                order,
              }),
            ),
          ),
        ),
      )
    },
    [A, B, POOLED] as const,
  )
  await expect(page.locator('.mc-chart-mark')).toHaveCount(4 + 3)
  await settled(page)
}

const figure = (page: Page, i: number) => page.locator('figure').nth(i)
const mark = (where: Locator, name: string | RegExp) =>
  where.getByRole('img', { name })

/** A box's offset from its figure's top left, in px. */
const offset = async (where: Locator, figure: Locator) => {
  const fig = await figure.elementHandle()
  return where.evaluate((el, fig) => {
    const [a, b] = [el, fig!].map((e) => e.getBoundingClientRect())
    return {
      x: a!.x - b!.x,
      y: a!.y - b!.y,
      width: a!.width,
      height: a!.height,
    }
  }, fig)
}

test('two plots on one domain and order put the null line at one x and each key at one y', async ({
  page,
}) => {
  await mountPair(page)
  const [fa, fb] = [figure(page, 0), figure(page, 1)]
  const alone = await page.evaluate(
    ([a, b, pooled]) => {
      const { forestDomain } = window.harness.ui
      return [
        forestDomain({}, a!, [pooled!]),
        forestDomain({}, b!),
        forestDomain({}, a!, b!, [pooled!]),
      ]
    },
    [A, B, POOLED] as const,
  )
  expect(alone[0]).not.toEqual(alone[1])
  expect(alone[0]).not.toEqual(alone[2])
  const [nullA, nullB] = await Promise.all(
    [fa, fb].map(
      async (f) => (await offset(f.locator('.mc-chart-reference line'), f)).x,
    ),
  )
  expect(nullA).toBeGreaterThan(0)
  expect(Math.abs(nullA! - nullB!)).toBeLessThanOrEqual(0.5)
  for (const name of [/^Alpha:/, /^Gamma:/]) {
    const [ya, yb] = await Promise.all(
      [fa, fb].map(
        async (f) =>
          (await offset(mark(f, name).locator('.mc-chart-hit'), f)).y,
      ),
    )
    expect(Math.abs(ya! - yb!), String(name)).toBeLessThanOrEqual(0.5)
  }
  // Beta is Plot B's empty row, in the place it has in Plot A.
  const beta = (f: Locator, name: string | RegExp) =>
    mark(f, name).locator('.mc-chart-hit')
  expect(
    Math.abs(
      (await offset(beta(fa, /^Beta:/), fa)).y -
        (await offset(beta(fb, 'b: left out'), fb)).y,
    ),
  ).toBeLessThanOrEqual(0.5)
})

test('each mark is said in its words, the empty row, the pooled estimate and its prediction interval too', async ({
  page,
}) => {
  await mountPair(page)
  const [fa, fb] = [figure(page, 0), figure(page, 1)]
  await expectSaidInWords(mark(fa, /^Alpha:/), [
    'RR 0.60',
    '95% CI 0.40 to 0.90',
    'weight 40.0%',
  ])
  await expectSaidInWords(mark(fa, /^Pooled:/), [
    'RR 0.90',
    '95% CI 0.60 to 1.30',
    'prediction interval 0.40 to 2.00',
  ])
  await expectSaidInWords(mark(fb, /^Alpha:/), [
    'RR 0.66',
    'interval 0.40 to 0.90',
  ])
  await expectSaidInWords(mark(fb, 'b: left out'), 'left out')
  await expect(mark(fb, /^Pooled:/)).toHaveCount(0)
  await mark(fa, /^Alpha:/).hover()
  await expect(fa.locator('.mc-chart-callout')).toContainText('Alpha: RR 0.60')
})

test('the arrow keys move down the rows in order, through the empty row, and End reaches the pooled estimate', async ({
  page,
}) => {
  await mountPair(page)
  const [fa, fb] = [figure(page, 0), figure(page, 1)]
  await mark(fb, /^Alpha:/).focus()
  for (const name of ['b: left out', /^Gamma:/]) {
    await page.keyboard.press('ArrowDown')
    await expect(mark(fb, name)).toBeFocused()
  }
  await mark(fa, /^Alpha:/).focus()
  await page.keyboard.press('End')
  await expect(mark(fa, /^Pooled:/)).toBeFocused()
})

test('the table holds every row with its interval and weight, the empty row, and the prediction interval', async ({
  page,
}) => {
  await mountPair(page)
  const [fa, fb] = [figure(page, 0), figure(page, 1)]
  await fa.locator('summary').click()
  await fb.locator('summary').click()
  const rows = (f: Locator) =>
    f
      .locator('tbody tr')
      .evaluateAll((trs) =>
        trs.map((tr) => [...tr.children].map((c) => c.textContent).join(' | ')),
      )
  expect(await rows(fa)).toEqual([
    'Alpha | 0.60 | 0.40 to 0.90 | 40.0%',
    'Beta | 0.80 | 0.50 to 1.30 | 10.0%',
    'Gamma | 1.40 | 0.90 to 2.20 | 50.0%',
    'Pooled | 0.90 | 0.60 to 1.30 | ',
    'Pooled, prediction interval |  | 0.40 to 2.00 | ',
  ])
  expect(await rows(fb)).toContain('b | left out')
  await expect(fa.getByRole('columnheader').allTextContents()).resolves.toEqual(
    ['Study', 'RR', '95% CI', 'Weight'],
  )
  await expect(fb.getByRole('columnheader').allTextContents()).resolves.toEqual(
    ['Study', 'RR', 'Interval', 'Weight'],
  )
})

test('the columns are text in the margins: the label, “RR (95% CI)”, or “RR (interval)” with no level, and the weight', async ({
  page,
}) => {
  await mountPair(page)
  const [fa, fb] = [figure(page, 0), figure(page, 1)]
  expect(await fb.locator('svg text').allTextContents()).toContain(
    'RR (interval)',
  )
  const texts = await fa
    .locator('svg text')
    .evaluateAll((all) => all.map((t) => t.textContent))
  for (const text of [
    'Study',
    'RR (95% CI)',
    'Weight',
    'Alpha',
    '0.60 (0.40–0.90)',
    '40.0%',
  ])
    expect(texts, text).toContain(text)
  expect(
    await fa
      .locator('.mc-forest-cell')
      .first()
      .evaluate((t) => getComputedStyle(t).fontVariantNumeric),
  ).toContain('tabular-nums')
})

test('two linear plots with the null inside their domain and spans of their own draw the null line at one x', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const row = (key: string, low: number, high: number) => ({
      key,
      label: key,
      estimate: (low + high) / 2,
      low,
      high,
    })
    const a = [row('a', -3.5, 1.2), row('b', -1, 2)]
    const b = [row('a', -0.5, 5.5)]
    const domain = ui.forestDomain({ scale: 'linear' }, a, b)
    const plot = (label: string, studies: typeof a) =>
      h(
        'div',
        { style: { flex: '1 1 0', minWidth: 0 } },
        h(ui.ForestPlot, {
          label,
          measure: 'MD',
          scale: 'linear',
          studies,
          domain,
        }),
      )
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Linear'),
        h(
          'div',
          { style: { display: 'flex', gap: 24 } },
          plot('Left', a),
          plot('Right', b),
        ),
      ),
    )
  })
  const [fa, fb] = [figure(page, 0), figure(page, 1)]
  await expect(page.locator('.mc-chart-reference line')).toHaveCount(2)
  await settled(page)
  const alone = await page.evaluate(() => {
    const { forestDomain } = window.harness.ui
    const row = (low: number, high: number) => ({ low, high })
    return [
      forestDomain({ scale: 'linear' }, [row(-3.5, 1.2), row(-1, 2)]),
      forestDomain({ scale: 'linear' }, [row(-0.5, 5.5)]),
    ]
  })
  expect(alone[0]).not.toEqual(alone[1])
  const [nullA, nullB] = await Promise.all(
    [fa, fb].map(
      async (f) => (await offset(f.locator('.mc-chart-reference line'), f)).x,
    ),
  )
  // The domain holds the null with intervals on both sides: the line is inside the plot.
  const axis = await offset(fa.locator('.mc-chart-axis line').first(), fa)
  expect(nullA).toBeGreaterThan(axis.x + 1)
  expect(nullA).toBeLessThan(axis.x + axis.width - 1)
  expect(Math.abs(nullA! - nullB!)).toBeLessThanOrEqual(0.5)
})

test('a negative number is written as Intl.NumberFormat writes it, in the margins, the words and the table', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(ui.ForestPlot, {
        label: 'Negative',
        measure: 'MD',
        scale: 'linear',
        studies: [
          { key: 'a', label: 'A', estimate: -0.5, low: -1.25, high: 0.5 },
        ],
      }),
    )
  })
  const f = page.locator('figure')
  await expect(f.locator('.mc-chart-mark')).toHaveCount(1)
  expect(await f.locator('svg text').allTextContents()).toContain(
    '-0.50 (-1.25\u20130.50)',
  )
  await expectSaidInWords(mark(f, /^A:/), ['MD -0.50', '-1.25 to 0.50'])
  await f.locator('summary').click()
  await expect(f.locator('tbody tr')).toHaveText(/-0\.50.*-1\.25 to 0\.50/)
})

test('a point outside a given domain is not drawn, and a null outside it draws no line', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(ui.ForestPlot, {
        label: 'Outside',
        measure: 'RR',
        studies: [
          { key: 'a', label: 'In', estimate: 3, low: 2.5, high: 6 },
          { key: 'b', label: 'Out', estimate: 1, low: 0.5, high: 5 },
        ],
        pooled: { key: 'p', label: 'Pooled', estimate: 20, low: 4, high: 30 },
        domain: [2, 8],
      }),
    )
  })
  const f = page.locator('figure')
  await expect(f.locator('.mc-chart-mark')).toHaveCount(3)
  await expect(f.locator('.mc-chart-reference')).toHaveCount(0)
  await expect(mark(f, /^In:/).locator('rect.mc-chart-point')).toHaveCount(1)
  await expect(mark(f, /^Out:/).locator('rect.mc-chart-point')).toHaveCount(0)
  await expect(mark(f, /^Out:/).locator('path.mc-chart-interval')).toHaveCount(
    1,
  )
  await expect(mark(f, /^Pooled:/).locator('path.mc-chart-point')).toHaveCount(
    0,
  )
})

test('a repeated key is one row, and the pooled key is no study row', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const row = (key: string) => ({
      key,
      label: key,
      estimate: 1,
      low: 0.5,
      high: 2,
    })
    return mount(
      h(ui.ForestPlot, {
        label: 'Keys',
        measure: 'RR',
        studies: [row('a'), row('p')],
        pooled: row('p'),
        order: ['a', 'a', 'b'],
      }),
    )
  })
  // a, the empty row b, then the pooled estimate: p is not also a study row.
  await expect(page.locator('figure .mc-chart-mark')).toHaveCount(3)
})

test('a square’s area follows its weight, and the pooled diamond spans its interval', async ({
  page,
}) => {
  await mountPair(page)
  const fa = figure(page, 0)
  const side = async (name: RegExp) =>
    (await offset(mark(fa, name).locator('rect.mc-chart-point'), fa)).width
  const [heavy, light] = [await side(/^Gamma:/), await side(/^Beta:/)]
  // Weights 0.5 and 0.1: the areas are as 5 to 1, the sides as the root of it.
  expect((heavy / light) ** 2).toBeCloseTo(5, 0)
  const diamond = await offset(
    mark(fa, /^Pooled:/).locator('path.mc-chart-point'),
    fa,
  )
  const zero = await offset(fa.locator('.mc-chart-reference line'), fa)
  // Pooled 0.6 to 1.3 on a log scale about the null line at 1: the left end is
  // further from it than the right, and the diamond reaches both.
  expect(diamond.x).toBeLessThan(zero.x)
  expect(diamond.x + diamond.width).toBeGreaterThan(zero.x)
  const [left, right] = [zero.x - diamond.x, diamond.x + diamond.width - zero.x]
  expect(left / right).toBeCloseTo(Math.log(1 / 0.6) / Math.log(1.3), 0)
})

test('an interval past the domain ends in an open arrow at the plot’s edge', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(ui.ForestPlot, {
        label: 'Clipped',
        measure: 'RR',
        studies: [
          { key: 'a', label: 'Wide', estimate: 1, low: 0.1, high: 20 },
          { key: 'b', label: 'Narrow', estimate: 1, low: 0.6, high: 1.5 },
        ],
        domain: [0.5, 2],
      }),
    )
  })
  const f = page.locator('figure')
  await expect(f.locator('.mc-chart-mark')).toHaveCount(2)
  // A cap is one segment, an arrowhead two: a closed interval has 3 L's, one open at both ends 5.
  const segments = (name: RegExp) =>
    mark(f, name)
      .locator('path.mc-chart-interval')
      .getAttribute('d')
      .then((d) => d!.match(/L/g)!.length)
  expect(await segments(/^Wide:/)).toBe(5)
  expect(await segments(/^Narrow:/)).toBe(3)
  const wide = await offset(
    mark(f, /^Wide:/).locator('path.mc-chart-interval'),
    f,
  )
  const narrow = await offset(
    mark(f, /^Narrow:/).locator('path.mc-chart-interval'),
    f,
  )
  const axis = await offset(f.locator('.mc-chart-axis line').first(), f)
  expect(wide.x).toBeGreaterThanOrEqual(axis.x - 5)
  expect(wide.x + wide.width).toBeLessThanOrEqual(axis.x + axis.width + 5)
  expect(wide.width).toBeGreaterThan(narrow.width)
})

for (const scheme of ['light', 'dark'] as const)
  test(
    `axe finds nothing in ${scheme}, the table closed or open`,
    { tag: '@chromium-only' },
    async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await mountPair(page)
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      for (const open of [false, true]) {
        if (open)
          for (const summary of await page.locator('summary').all())
            await summary.click()
        expect(
          (
            await new AxeBuilder({ page })
              .withTags([
                'wcag2a',
                'wcag2aa',
                'wcag21a',
                'wcag21aa',
                'wcag22aa',
              ])
              .analyze()
          ).violations,
        ).toEqual([])
      }
    },
  )

test.describe('rendered values', () => {
  const mountLinks = (page: Page) =>
    page.evaluate(
      ([a, pooled]) => {
        const { ui, h, mount } = window.harness
        return mount(
          h(
            'main',
            null,
            h('h1', null, 'Forest'),
            h(ui.ForestPlot, {
              label: 'Plot A',
              measure: 'RR',
              level: 95,
              studies: a!,
              pooled: pooled!,
              renderValue: (key: string, column: string, text: string) =>
                h('a', { href: `#${key}-${column}` }, text),
            }),
          ),
        )
      },
      [A, POOLED] as const,
    )

  test(
    'axe finds nothing, and the links are in the tab order beside the marks, which keep their arrow keys',
    { tag: '@chromium-only' },
    async ({ page }) => {
      await page.goto('/')
      await mountLinks(page)
      await expect(page.locator('figure a')).toHaveCount(11)
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
            .analyze()
        ).violations,
      ).toEqual([])
      // The links are outside the marks: none is an image's descendant.
      await expect(page.locator('[role="img"] a')).toHaveCount(0)
      const first = page.locator('figure a').first()
      await first.focus()
      await page.keyboard.press('ArrowDown')
      await expect(first).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(page.locator('figure a').nth(1)).toBeFocused()
    },
  )
})

test.describe('the catalogue page', () => {
  test.use({
    baseURL: sampler,
  })

  test('draws its plots with no horizontal scroll at 375px, in both schemes', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto('/forest-plot/')
      await expect(
        page.getByRole('group', { name: /Risk ratio of severe toxicity/ }),
      ).toHaveCount(2)
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
      ).toBe(true)
      // The plot holds its least width: the example scrolls in its own box.
      for (const plot of await page.locator('figure > svg > svg').all())
        expect((await plot.boundingBox())!.width).toBeGreaterThanOrEqual(200)
    }
  })

  test('the pair shares its null line and its rows, and leaves out the trials one lacks', async ({
    page,
  }) => {
    await page.goto('/forest-plot/')
    const [a, b] = ['severe', 'mild'].map((kind) =>
      page
        .locator('figure')
        .filter({ has: page.getByRole('group', { name: new RegExp(kind) }) })
        .last(),
    )
    await expect(a!.locator('.mc-chart-mark')).toHaveCount(6)
    await expect(mark(b!, 'south: left out')).toBeAttached()
    // Hydrated: each plot has redrawn at its box's width.
    await expect(page.locator('figure svg[viewBox]').first()).toBeVisible()
    await page.waitForLoadState('networkidle')
    const [nullA, nullB] = await Promise.all(
      [a!, b!].map(
        async (f) => (await offset(f.locator('.mc-chart-reference line'), f)).x,
      ),
    )
    expect(nullA).toBeGreaterThan(0)
    expect(Math.abs(nullA! - nullB!)).toBeLessThanOrEqual(0.5)
    const [northA, northB] = await Promise.all(
      [a!, b!].map(
        async (f) =>
          (await offset(mark(f, /^North trial:/).locator('.mc-chart-hit'), f))
            .y,
      ),
    )
    expect(Math.abs(northA! - northB!)).toBeLessThanOrEqual(0.5)
  })
})
