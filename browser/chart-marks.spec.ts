import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Compile-only: a band scale's axis runs down the left alone. */
export function typeChecks(ui: typeof window.harness.ui) {
  const rows = ui.scaleBand(['A', 'B'], [0, 100])
  ui.Axis({ scale: rows, side: 'left' })
  // @ts-expect-error a band scale along the bottom
  ui.Axis({ scale: rows, side: 'bottom' })
}

const SHAPES = ['circle', 'square', 'diamond', 'triangle'] as const
const SERIES = [1, 2, 3, 'ink'] as const

/** Every mark in every series, two reference lines, two axes and a legend, in one chart. */
const mountChart = async (page: Page) => {
  await page.goto('/')
  await page.evaluate(
    ([shapes, series]) => {
      const { ui, h, mount } = window.harness
      const plot = { width: 300, height: 200 }
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Chart'),
          h(ui.Legend, {
            items: series.map((s, i) => ({
              label: `Series ${s}`,
              series: s,
              shape: shapes[i]!,
            })),
          }),
          h(
            'svg',
            {
              width: 400,
              height: 280,
              role: 'img',
              'aria-label': 'Every mark',
            },
            h(
              'g',
              { transform: 'translate(60, 30)' },
              h(ui.Axis, {
                scale: ui.scaleLinear([0, 100], [0, plot.width]),
                side: 'bottom',
                label: 'Rate',
                grid: true,
                plot,
              }),
              h(ui.Axis, {
                scale: ui.scaleBand(['A', 'B', 'C', 'D'], [0, plot.height]),
                side: 'left',
                label: 'Region',
                plot,
              }),
              h(
                'svg',
                { width: plot.width, height: plot.height, overflow: 'visible' },
                h(ui.ReferenceLine, { x: 150, label: 'No effect' }),
                h(ui.ReferenceLine, { y: 100, label: 'Mean' }),
              ),
              series.flatMap((s, row) => [
                ...shapes.map((shape, col) =>
                  h(ui.PointMark, {
                    key: `${row}${col}`,
                    x: 20 + col * 30,
                    y: 20 + row * 40,
                    shape,
                    series: s,
                  }),
                ),
                h(ui.IntervalMark, {
                  key: `x${row}`,
                  x0: 150,
                  x1: 250,
                  y: 20 + row * 40,
                  series: s,
                }),
                h(ui.IntervalMark, {
                  key: `y${row}`,
                  y0: 10,
                  y1: 190,
                  x: 260 + row * 10,
                  series: s,
                }),
              ]),
            ),
          ),
        ),
      )
    },
    [SHAPES, SERIES] as const,
  )
  await expect(page.locator('.mc-chart-axis')).toHaveCount(2)
}

/** Each role's colour as this engine computes it. */
const roles = (page: Page, names: string[]) =>
  page.evaluate(
    (names) =>
      Object.fromEntries(
        names.map((name) => {
          const probe = document.body.appendChild(document.createElement('i'))
          probe.style.color = `var(--mc-${name})`
          const colour = getComputedStyle(probe).color
          probe.remove()
          return [name, colour]
        }),
      ),
    names,
  )

const role = (s: (typeof SERIES)[number]) =>
  s === 'ink' ? 'ink' : `series-${s}`

for (const scheme of ['light', 'dark'] as const) {
  test(`each mark paints in its series role, in ${scheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await mountChart(page)
    const colours = await roles(page, [...SERIES.map(role), 'ink-secondary'])
    const paint = (selector: string, property: 'fill' | 'stroke') =>
      page
        .locator(selector)
        .evaluateAll(
          (marks, property) =>
            marks.map((mark) => getComputedStyle(mark)[property]),
          property,
        )
    expect(await paint('svg > g > .mc-chart-point', 'fill')).toEqual(
      SERIES.flatMap((s) => SHAPES.map(() => colours[role(s)])),
    )
    expect(await paint('.mc-chart-legend .mc-chart-point', 'fill')).toEqual(
      SERIES.map((s) => colours[role(s)]),
    )
    expect(await paint('.mc-chart-interval', 'stroke')).toEqual(
      SERIES.flatMap((s) => [colours[role(s)], colours[role(s)]]),
    )
    expect(await paint('.mc-chart-reference line', 'stroke')).toEqual([
      colours['ink-secondary'],
      colours['ink-secondary'],
    ])
    expect(
      await page
        .locator('.mc-chart-reference line')
        .evaluateAll((lines) =>
          lines.map((line) => getComputedStyle(line).strokeDasharray),
        ),
    ).not.toContain('none')
  })
}

test('every text of an axis, reference line and legend is in ink or secondary ink', async ({
  page,
}) => {
  await mountChart(page)
  const ink = Object.values(await roles(page, ['ink', 'ink-secondary']))
  const texts = await page
    .locator('.mc-chart-axis text, .mc-chart-reference text')
    .evaluateAll((texts) => texts.map((text) => getComputedStyle(text).fill))
  const words = await page
    .locator('.mc-chart-legend li')
    .evaluateAll((items) => items.map((item) => getComputedStyle(item).color))
  expect(texts.length).toBeGreaterThan(8)
  for (const colour of [...texts, ...words]) expect(ink).toContain(colour)
})

test('a point is never under 8px, whatever its size', async ({ page }) => {
  await page.goto('/')
  await page.evaluate((shapes) => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'svg',
        { width: 200, height: 40 },
        shapes.map((shape, i) =>
          h(ui.PointMark, {
            key: shape,
            x: 20 + i * 40,
            y: 20,
            shape,
            size: 1,
          }),
        ),
      ),
    )
  }, SHAPES)
  await expect(page.locator('.mc-chart-point')).toHaveCount(4)
  const boxes = await page.locator('.mc-chart-point').evaluateAll((points) =>
    points.map((point) => {
      const { width, height } = (point as SVGGraphicsElement).getBBox()
      return { width, height }
    }),
  )
  expect(boxes).toHaveLength(4)
  for (const { width, height } of boxes) {
    expect(width).toBeGreaterThanOrEqual(8)
    expect(height).toBeGreaterThanOrEqual(8)
  }
})

test('an interval has a cap at each closed end and an arrowhead at an open one, across and upright', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'svg',
        { width: 300, height: 300 },
        h(ui.IntervalMark, { x0: 100, x1: 200, y: 50, open: 'start' }),
        h(ui.IntervalMark, { y0: 100, y1: 200, x: 50, open: 'end' }),
      ),
    )
  })
  await expect(page.locator('.mc-chart-interval')).toHaveCount(2)
  const [across, upright] = await page
    .locator('.mc-chart-interval')
    .evaluateAll((paths) => {
      const [a, b] = paths as SVGGeometryElement[]
      const hit = (path: SVGGeometryElement, x: number, y: number) =>
        path.isPointInStroke(new DOMPoint(x, y))
      const box = (path: SVGGeometryElement) => {
        const { x, y, width, height } = path.getBBox()
        return { x, y, width, height }
      }
      return [
        {
          box: box(a!),
          startCap: hit(a!, 100, 47),
          startHead: hit(a!, 103, 47),
          endCap: hit(a!, 200, 47),
        },
        {
          box: box(b!),
          startCap: hit(b!, 47, 100),
          endCap: hit(b!, 47, 200),
          endHead: hit(b!, 47, 197),
        },
      ]
    })
  expect(across).toMatchObject({
    box: { x: 100, width: 100, height: 8 },
    startCap: false,
    startHead: true,
    endCap: true,
  })
  expect(upright).toMatchObject({
    box: { y: 100, height: 100, width: 8 },
    startCap: true,
    endCap: false,
    endHead: true,
  })
})

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).getTime()

/** Bottom axes on each kind of scale, and left ones, laid out at `width` px. */
const axisLabels = async (page: Page, width: number) => {
  await page.evaluate(
    ([width, dates]) => {
      const { ui, h, mount } = window.harness
      const across: [number, number] = [0, width]
      const [from, to, monthFrom, monthTo] = dates.map((t) => new Date(t))
      const bottoms = [
        ui.scaleLinear([0, 100], across),
        ui.scaleLinear([0, 1234567], across),
        ui.scaleLinear([-0.003, 0.004], across),
        ui.scaleLog([0.5, 8], across),
        ui.scaleLog([1, 100000], across),
        ui.scaleTime([from!, to!], across),
        ui.scaleTime([monthFrom!, monthTo!], across),
      ]
      const lefts = [
        ui.scaleLinear([0, 1234567], [width, 0]),
        ui.scaleLog([0.5, 8], [width, 0]),
      ]
      return mount(
        h(
          'div',
          null,
          [...bottoms, ...lefts].map((scale, i) =>
            h(
              'svg',
              {
                key: i,
                width: width + 160,
                height: i < bottoms.length ? 60 : width + 40,
                style: { display: 'block' },
              },
              h(
                'g',
                { transform: 'translate(80, 20)' },
                h(ui.Axis, {
                  scale,
                  side: i < bottoms.length ? 'bottom' : 'left',
                  plot: { width, height: 0 },
                }),
              ),
            ),
          ),
        ),
      )
    },
    [
      width,
      [
        day('1990-01-01'),
        day('2020-01-01'),
        day('2026-01-01'),
        day('2026-07-01'),
      ],
    ] as const,
  )
  await expect(page.locator('.mc-chart-axis')).toHaveCount(9)
  return page.locator('.mc-chart-axis').evaluateAll((axes) =>
    axes.map((axis) =>
      [...axis.querySelectorAll('text')].map((text) => {
        const { left, right, top, bottom } = text.getBoundingClientRect()
        return { text: text.textContent, left, right, top, bottom }
      }),
    ),
  )
}

for (const width of [160, 320, 1280]) {
  test(`at a plot ${width}px wide no two axis labels overlap, and bottom ticks sit 48px apart`, async ({
    page,
  }) => {
    await page.goto('/')
    const axes = await axisLabels(page, width)
    expect(axes).toHaveLength(9)
    for (const [i, labels] of axes.entries()) {
      expect(labels.length, `axis ${i}`).toBeGreaterThan(0)
      for (const [j, a] of labels.entries())
        for (const b of labels.slice(j + 1))
          expect(
            a.right <= b.left ||
              b.right <= a.left ||
              a.bottom <= b.top ||
              b.bottom <= a.top,
            `axis ${i}: ${a.text} and ${b.text}`,
          ).toBe(true)
      if (i < 7) {
        const centres = labels.map(({ left, right }) => (left + right) / 2)
        for (const [j, centre] of centres.slice(1).entries())
          expect(centre - centres[j]!, `axis ${i}`).toBeGreaterThanOrEqual(
            48 - 0.5,
          )
      }
    }
  })
}

test('a Legend is a list named Legend, each item its shape beside its words', async ({
  page,
}) => {
  await mountChart(page)
  const legend = page.getByRole('list', { name: 'Legend' })
  await expect(legend.getByRole('listitem')).toHaveText(
    SERIES.map((s) => `Series ${s}`),
  )
  expect(
    await legend
      .locator('li > svg > .mc-chart-point')
      .evaluateAll((shapes) => shapes.map((shape) => shape.tagName)),
  ).toEqual(['circle', 'rect', 'path', 'path'])
})

test('under forced colours every mark, axis line and legend shape is a system colour', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'forced colours is emulated in Chromium',
  )
  await page.emulateMedia({ forcedColors: 'active' })
  await mountChart(page)
  const system = await page.evaluate(() =>
    ['CanvasText', 'GrayText', 'LinkText', 'ButtonText'].map((name) => {
      const probe = document.body.appendChild(document.createElement('i'))
      probe.style.color = name
      const colour = getComputedStyle(probe).color
      probe.remove()
      return colour
    }),
  )
  const painted = await page.evaluate(() => [
    ...[...document.querySelectorAll('.mc-chart-point')].map(
      (point) => getComputedStyle(point).fill,
    ),
    ...[
      ...document.querySelectorAll(
        '.mc-chart-interval, .mc-chart-axis line, .mc-chart-reference line',
      ),
    ].map((line) => getComputedStyle(line).stroke),
  ])
  expect(painted.length).toBeGreaterThan(20)
  for (const colour of painted) expect(system).toContain(colour)
})

test(
  'axe finds nothing in light or dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await mountChart(page)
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
