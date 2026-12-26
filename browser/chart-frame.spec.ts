import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChartFrame } from '@metacensus/library-ui'
import { sampler } from './origins'
import {
  expectFadeOnly,
  expectInstant,
  hold,
  landed,
  release,
  stops,
} from './rules/motion.js'
import { expectRingInside } from './rules/ring'
import { expectSaidInWords } from './rules/words.js'

/** Compile-only: a chart always carries its table. */
export function typeChecks(ui: typeof window.harness.ui) {
  const children = () => null
  ui.ChartFrame({ label: 'C', height: 100, marks: [], table: 'T', children })
  // @ts-expect-error a chart with no table
  ui.ChartFrame({ label: 'C', height: 100, marks: [], children })
}

const MARKS = ['North: 12%', 'Centre: 30%', 'South: 45%', 'Islands: 60%']

/** A chart of one point per region in `marks`, between a button before it
 *  and the table's summary after it. Mounted again on the same page, it
 *  rerenders the chart, keeping its state. */
const mountChart = async (page: Page, marks: readonly string[] = MARKS) => {
  if (page.url() === 'about:blank') await page.goto('/')
  await page.evaluate((marks) => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Chart'),
        h(ui.Button, { variant: 'secondary' }, 'Before'),
        h(
          'div',
          { id: 'box' },
          h(ui.ChartFrame, {
            label: 'Rate by region',
            height: 200,
            marks,
            table: h(
              'table',
              null,
              h(
                'tbody',
                null,
                marks.map((words) =>
                  h('tr', { key: words }, h('td', null, words)),
                ),
              ),
            ),
            children: ({ width, height }) => {
              const x = ui.scaleLinear([0, 100], [0, width])
              const y = ui.scaleBand(
                marks.map((words) => words.split(':')[0]!),
                [0, height],
              )
              return [
                h(ui.Axis, { key: 'x', scale: x, side: 'bottom' }),
                h(ui.Axis, { key: 'y', scale: y, side: 'left' }),
                ...marks.map((words, index) => {
                  const [region, rate] = words.split(': ')
                  const at = x(parseFloat(rate!))
                  return h(ui.ChartMark, {
                    key: words,
                    index,
                    hit: { x: at - 2, y: y(region!), width: 4, height: 4 },
                    children: h(ui.PointMark, { x: at, y: y(region!) + 2 }),
                  })
                }),
              ]
            },
          }),
        ),
      ),
    )
  }, marks)
  await expect(page.locator('.mc-chart-mark')).toHaveCount(marks.length)
}

const chart = (page: Page) =>
  page.getByRole('group', { name: 'Rate by region' })
const mark = (page: Page, i: number) =>
  page.getByRole('img', { name: MARKS[i], exact: true })
const callout = (page: Page) => page.locator('.mc-chart-callout')
const hint = (page: Page) => page.locator('.mc-chart-hint')

/** Mounts the chart afresh below the fold, so it arms. */
const armed = async (page: Page) => {
  if (page.url() === 'about:blank') await page.goto('/')
  await page.evaluate(() => {
    const { h, mount } = window.harness
    document.getElementById('root')!.style.paddingTop = '150vh'
    scrollTo(0, 0)
    return mount(h('p', null, 'Nothing yet'))
  })
  await mountChart(page)
}

for (const viewport of [320, 768, 1280]) {
  test(`at ${viewport}px the chart measures its box, and follows a resize`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: viewport, height: 800 })
    await mountChart(page)
    /** The SVG's drawn width, its viewBox's width and its box's width. */
    const widths = () =>
      page.locator('#box').evaluate((box) => {
        const svg = box.querySelector('svg')!
        return [
          svg.getBoundingClientRect().width,
          svg.viewBox.baseVal.width,
          box.getBoundingClientRect().width,
        ]
      })
    const fits = async () => {
      const [drawn, viewBox, box] = await widths()
      return Math.abs(drawn! - box!) <= 1 && Math.abs(viewBox! - box!) <= 1
    }
    await expect.poll(fits).toBe(true)
    await page
      .locator('#box')
      .evaluate((box, half) => (box.style.width = `${half}px`), viewport / 2)
    await expect.poll(fits).toBe(true)
    expect((await widths())[2]).toBe(viewport / 2)
  })
}

test('the chart is one tab stop whose arrows, Home and End move between marks, and Tab leaves', async ({
  page,
}) => {
  await mountChart(page)
  await page.getByRole('button', { name: 'Before' }).focus()
  await page.keyboard.press('Tab')
  await expect(mark(page, 0)).toBeFocused()
  for (const [key, i] of [
    ['ArrowRight', 1],
    ['ArrowDown', 2],
    ['ArrowLeft', 1],
    ['ArrowUp', 0],
    ['ArrowUp', 0],
    ['End', 3],
    ['ArrowDown', 3],
    ['Home', 0],
    ['ArrowRight', 1],
  ] as const) {
    await page.keyboard.press(key)
    await expect(mark(page, i), key).toBeFocused()
    await expect(callout(page)).toHaveText(MARKS[i]!)
  }
  await page.keyboard.press('Tab')
  await expect(page.locator('summary')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(mark(page, 1)).toBeFocused()
})

test('the focus ring draws on the focused mark’s hit area alone', async ({
  page,
}) => {
  await mountChart(page)
  await page.getByRole('button', { name: 'Before' }).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('ArrowRight')
  const ring = await page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('i'))
    probe.style.color = 'var(--mc-ink-accent)'
    const colour = getComputedStyle(probe).color
    probe.remove()
    return colour
  })
  const strokes = await page
    .locator('.mc-chart-hit')
    .evaluateAll((hits) => hits.map((hit) => getComputedStyle(hit).stroke))
  expect(strokes).toEqual(['none', ring, 'none', 'none'])
})

test('each mark is said in its words, and a callout hidden from assistive tech shows the hovered one’s at the top centre of its hit area', async ({
  page,
}) => {
  await mountChart(page)
  await expect(chart(page)).toHaveAccessibleDescription(
    'Arrow keys move between marks',
  )
  await expect(callout(page)).toHaveCount(0)
  for (const [i, words] of MARKS.entries())
    await expectSaidInWords(mark(page, i), words)
  for (const i of [2, 0]) {
    await mark(page, i).hover()
    await expect(callout(page)).toHaveText(MARKS[i]!)
    await expect(callout(page)).toHaveAttribute('aria-hidden', 'true')
    await landed(page)
    const [box, hit] = await Promise.all([
      callout(page).locator('.mc-chart-callout-box').boundingBox(),
      page.locator('.mc-chart-hit').nth(i).boundingBox(),
    ])
    expect(box!.x + box!.width / 2).toBeCloseTo(hit!.x + hit!.width / 2, 0)
    expect(hit!.y - (box!.y + box!.height)).toBeGreaterThanOrEqual(0)
    expect(hit!.y - (box!.y + box!.height)).toBeLessThanOrEqual(8)
  }
  await page.mouse.move(0, 0)
  await expect(callout(page)).toHaveCount(0)
})

test('while a mark is active the others dim to 0.4, and all show whole once none is', async ({
  page,
}) => {
  await mountChart(page)
  const opacities = () =>
    page
      .locator('.mc-chart-mark')
      .evaluateAll((marks) => marks.map((m) => getComputedStyle(m).opacity))
  await mark(page, 1).hover()
  await expect.poll(opacities).toEqual(['0.4', '1', '0.4', '0.4'])
  await page.mouse.move(0, 0)
  await expect.poll(opacities).toEqual(['1', '1', '1', '1'])
})

test('the hint shows under the chart only while a mark has keyboard focus', async ({
  page,
}) => {
  await mountChart(page)
  await expect(hint(page)).toBeHidden()
  await mark(page, 0).hover()
  await expect(hint(page)).toBeHidden()
  await page.getByRole('button', { name: 'Before' }).focus()
  await page.keyboard.press('Tab')
  await expect(hint(page)).toHaveText('Arrow keys move between marks')
  await expect(hint(page)).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(hint(page)).toBeHidden()
})

test('the callout glides between marks under the pointer, fades in from 0.95 the first time, a fade under reduced motion, and lands at once after a key', async ({
  page,
}) => {
  await mountChart(page)
  await mark(page, 0).hover()
  // It grows from its bottom centre, the side toward the mark.
  expect(
    await callout(page)
      .locator('.mc-chart-callout-box')
      .evaluate((el: HTMLElement) => {
        const [x, y] = getComputedStyle(el)
          .transformOrigin.split(' ')
          .map(parseFloat)
        const share = (px: number, of: number) =>
          Math.round((px / of) * 10) / 10
        return [share(x!, el.offsetWidth), share(y!, el.offsetHeight)]
      }),
  ).toEqual([0.5, 1])
  await landed(page)
  // Long enough to read while it glides.
  await page.evaluate(() =>
    document.documentElement.style.setProperty('--mc-duration-move', '5s'),
  )
  await mark(page, 3).hover()
  await expect
    .poll(() =>
      callout(page).evaluate((el) =>
        el
          .getAnimations()
          .map((a) => (a as CSSTransition).transitionProperty)
          .join(),
      ),
    )
    .toBe('translate')
  await page.evaluate(() =>
    document.documentElement.style.removeProperty('--mc-duration-move'),
  )
  await stops(page, async () => {
    await page.mouse.move(0, 0)
    await expect(callout(page)).toHaveCount(0)
    await hold(page)
    await mark(page, 1).hover()
    // The callout's own translate places it; only its box moves in.
    await expectFadeOnly(callout(page).locator('.mc-chart-callout-box'))
    await release(page)
    await landed(page)
    await mark(page, 2).hover()
    await expect(callout(page)).toHaveText(MARKS[2]!)
    expect(
      await callout(page).evaluate((el) => el.getAnimations().length),
    ).toBe(0)
  })
  await page.mouse.move(0, 0)
  await page.evaluate(() => (document.documentElement.dataset.mcInput = 'key'))
  await page.getByRole('button', { name: 'Before' }).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('ArrowRight')
  await expectInstant(callout(page))
  await expectInstant(page.locator('.mc-chart-mark'))
  await page.evaluate(() => delete document.documentElement.dataset.mcInput)
})

test('below the fold its marks wait, and scrolled to they come in one after another within 300ms, then a redraw shows them at once', async ({
  page,
}) => {
  await armed(page)
  const frame = page.locator('.mc-chart-frame')
  const marks = page.locator('.mc-chart-mark')
  await expect(frame).toHaveAttribute('data-arrival', 'armed')
  await expect(marks.first()).toHaveCSS('opacity', '0')
  await frame.scrollIntoViewIfNeeded()
  await expect(frame).toHaveAttribute('data-arrival', 'in')
  // A step of the kit's 30ms, under 300ms over 4 marks.
  expect(
    await marks.evaluateAll((els) =>
      els.map((el) => parseFloat(getComputedStyle(el).animationDelay)),
    ),
  ).toEqual([0, 0.03, 0.06, 0.09])
  await expect(frame).toHaveAttribute('data-settled', '')
  await page.locator('#box').evaluate((box) => (box.style.width = '300px'))
  expect(
    await frame.evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0)
  await stops(page, async () => {
    await armed(page)
    // Long enough to read while they run.
    await page.evaluate(() =>
      document.documentElement.style.setProperty('--mc-duration-enter', '5s'),
    )
    await page.locator('.mc-chart-frame').scrollIntoViewIfNeeded()
    await expectFadeOnly(page.locator('.mc-chart-mark'))
    await page.evaluate(() =>
      document.documentElement.style.removeProperty('--mc-duration-enter'),
    )
  })
  await page.evaluate(
    () => (document.getElementById('root')!.style.paddingTop = ''),
  )
})

test('after the marks shrink below the hovered one, Tab enters on the last mark', async ({
  page,
}) => {
  await mountChart(page)
  await mark(page, 3).hover()
  await mountChart(page, MARKS.slice(0, 2))
  await expect(callout(page)).toHaveText(MARKS[1]!)
  await page.getByRole('button', { name: 'Before' }).focus()
  await page.keyboard.press('Tab')
  await expect(mark(page, 1)).toBeFocused()
})

test('after the marks shrink to none, the callout goes', async ({ page }) => {
  await mountChart(page)
  await mark(page, 3).hover()
  await mountChart(page, [])
  await expect(callout(page)).toHaveCount(0)
})

test('an arrow with Alt, Ctrl or Meta is left to the browser', async ({
  page,
}) => {
  await mountChart(page)
  await page.getByRole('button', { name: 'Before' }).focus()
  await page.keyboard.press('Tab')
  for (const key of ['Alt+ArrowRight', 'Control+End', 'Meta+ArrowDown'])
    expect(
      await mark(page, 0).evaluate((mark, key) => {
        const [modifier, name] = key.split('+')
        return mark.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: name,
            altKey: modifier === 'Alt',
            ctrlKey: modifier === 'Control',
            metaKey: modifier === 'Meta',
            bubbles: true,
            cancelable: true,
          }),
        )
      }, key),
      key,
    ).toBe(true)
  await expect(mark(page, 0)).toBeFocused()
})

test('a hidden box keeps the chart at its last width', async ({ page }) => {
  await mountChart(page)
  const viewBox = () =>
    page
      .locator('#box svg')
      .first()
      .evaluate((svg) => (svg as SVGSVGElement).viewBox.baseVal.width)
  // The chart first redraws from the server's width to the box's.
  const shown = await page
    .locator('#box')
    .evaluate((box) => box.getBoundingClientRect().width)
  await expect.poll(viewBox).toBe(shown)
  await page.locator('#box').evaluate((box) => (box.style.display = 'none'))
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  )
  expect(await viewBox()).toBe(shown)
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true })

  test('the callout shows the tapped mark’s words', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === 'firefox', 'Firefox emulates no touch screen')
    await mountChart(page)
    await mark(page, 3).tap()
    await expect(callout(page)).toHaveText(MARKS[3]!)
  })
})

test('each hit area measures at least 24 by 24px', async ({ page }) => {
  await mountChart(page)
  // WebKit measures an SVG shape off the 1/64px layout unit.
  const boxes = await page.locator('.mc-chart-hit').evaluateAll((hits) =>
    hits.map((hit) => {
      const { width, height } = hit.getBoundingClientRect()
      return [width, height].map((px) => Math.round(px * 64) / 64)
    }),
  )
  expect(boxes).toHaveLength(MARKS.length)
  for (const [width, height] of boxes) {
    expect(width).toBeGreaterThanOrEqual(24)
    expect(height).toBeGreaterThanOrEqual(24)
  }
})

test('print shows the table', async ({ page }) => {
  await mountChart(page)
  await expect(page.getByRole('cell', { name: MARKS[0] })).toBeHidden()
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('cell', { name: MARKS[0] })).toBeVisible()
})

test('the table’s summary is a text button whose chevron turns as it opens', async ({
  page,
}) => {
  await mountChart(page)
  const summary = page.locator('.mc-chart-table > summary')
  await expect(summary).toHaveClass(/mc-button mc-button-text/)
  const chevron = summary.locator('.mc-chart-table-chevron')
  await expect(chevron).toHaveCSS('rotate', 'none')
  await summary.click()
  await expect(chevron).toHaveCSS('rotate', '90deg')
})

test(
  'axe finds nothing in light or dark, the table closed or open, a mark active',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await mountChart(page)
    await mark(page, 1).hover()
    await landed(page)
    for (const open of [false, true]) {
      if (open) await page.locator('summary').click()
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme })
        await page.evaluate(() => {
          document.body.style.background = 'var(--mc-ground)'
          document.body.style.color = 'var(--mc-ink)'
        })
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
    }
  },
)

test.describe('the catalogue page', () => {
  test.use({
    baseURL: sampler,
  })

  test('draws both charts with no horizontal scroll at 375px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto('/chart-frame/')
    await expect(page.locator('.mc-chart-frame')).toHaveCount(2)
    await expect(
      page.getByRole('group', { name: /Odds ratio of severe toxicity/ }),
    ).toBeVisible()
    await expect(
      page.getByRole('group', { name: "This paper's review history" }),
    ).toBeVisible()
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true)
  })

  test.describe('with JS disabled', () => {
    test.use({ javaScriptEnabled: false })

    test('the server-drawn chart shows, and Enter on its summary opens its table', async ({
      page,
    }) => {
      await page.goto('/chart-frame/')
      const cell = page.getByRole('rowheader', { name: 'Colorectal' })
      await expect(page.locator('.mc-chart-mark').first()).toBeVisible()
      await expect(cell).toBeHidden()
      await page.locator('.mc-chart-table > summary').first().focus()
      await page.keyboard.press('Enter')
      await expect(cell).toBeVisible()
    })
  })
})

for (const display of ['grid', 'flex']) {
  test(`a scrolling plot in a ${display} parent follows it narrower, scrolling its frame`, async ({
    page,
  }) => {
    await page.goto('/')
    await page.evaluate((display) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'main',
          null,
          h(
            'div',
            { id: 'parent', style: { display, width: '900px' } },
            h(ui.ChartFrame, {
              label: 'Scrolling',
              height: 100,
              marks: [],
              table: h('table'),
              minPlotWidth: 500,
              children: () => null,
            }),
          ),
        ),
      )
    }, display)
    const frame = page.locator('.mc-chart-frame')
    // A flex item sizes by its basis, which a contained frame has none of.
    await frame.evaluate((el) => (el.style.flex = '1'))
    const svg = page.getByRole('group', { name: 'Scrolling' })
    const width = (px: number) =>
      page.locator('#parent').evaluate((el, px) => {
        el.style.width = `${px}px`
      }, px)
    for (const px of [900, 300]) {
      await width(px)
      await expect
        .poll(async () => (await frame.boundingBox())!.width)
        .toBeCloseTo(px, 0)
      expect(
        await svg.evaluate((el) => el.getBoundingClientRect().width),
      ).toBeGreaterThanOrEqual(500)
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true)
    }
    expect(await frame.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
      true,
    )
  })
}

test('a scrolling frame shows its summary’s focus ring whole', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(ui.ChartFrame, {
        label: 'Scrolling',
        height: 100,
        marks: [],
        table: h('table'),
        minPlotWidth: 500,
        children: () => null,
      }),
    )
  })
  await expectRingInside(
    page.locator('.mc-chart-table > summary'),
    '.mc-chart-frame',
  )
})

test.describe('under style-src self, with JS disabled', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 600 } })

  test('a plot with a least width scrolls its frame instead of shrinking', async ({
    page,
  }) => {
    await page.route('/chart', (route) =>
      route.fulfill({
        contentType: 'text/html',
        headers: {
          'content-security-policy': "default-src 'self'; style-src 'self'",
        },
        body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Chart</title><link rel="stylesheet" href="/harness.css"></head><body>${renderToStaticMarkup(
          h(ChartFrame, {
            label: 'Wide',
            height: 100,
            marks: [],
            table: h('table'),
            initialWidth: 300,
            minPlotWidth: 600,
            children: () => null,
          }),
        )}</body></html>`,
      }),
    )
    await page.goto('/chart')
    expect(await page.locator('[style]').count()).toBe(0)
    const svg = page.getByRole('group', { name: 'Wide' })
    await expect(svg).toHaveAttribute('data-scrolls', '')
    const width = (await svg.boundingBox())!.width
    expect(width).toBeGreaterThanOrEqual(600)
    expect(
      await page
        .locator('.mc-chart-frame')
        .evaluate((el) => el.scrollWidth > el.clientWidth),
    ).toBe(true)
  })
})
