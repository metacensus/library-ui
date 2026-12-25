import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { contrast, drawn } from './rules/contrast'
import { expectLeading } from './rules/leading'

const wide = 'Findings by site'
const long = 'A sentence that runs on so a line has to wrap. '.repeat(12)

const mount = async (page: Page, props: Record<string, unknown> = {}) => {
  await page.goto('/')
  await page.evaluate(
    ({ props, wide, long }) => {
      const { ui, h, mount } = window.harness
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      const cell = (tag: string, text: string) => h(tag, null, text)
      const row = (tag: string) => (n: number) =>
        h(
          'tr',
          null,
          ...[
            'Site',
            'Participants',
            'Dose',
            'Notes',
            'Follow-up',
            'Region',
          ].map((c) => cell(tag, `${c} ${n}`.repeat(tag === 'th' ? 1 : 2))),
        )
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Prose'),
          h(
            ui.Prose,
            { as: 'article', ...props },
            h('h2', null, 'The question'),
            h(
              'p',
              null,
              long,
              h('a', { href: '#a' }, 'a link'),
              ' and ',
              h('code', null, 'code'),
              ' and ',
              h('mark', null, 'a mark'),
              h('sup', null, '1'),
            ),
            h('h3', null, 'A list'),
            h('ul', null, h('li', null, 'One'), h('li', null, 'Two')),
            h('h4', null, 'Code'),
            h('pre', null, h('code', null, 'const dose = halve(base)')),
            h('hr'),
            h(
              'table',
              { tabIndex: 0, 'aria-label': wide },
              h('thead', null, row('th')(1)),
              h('tbody', null, row('td')(1), row('td')(2)),
            ),
            h(
              'figure',
              null,
              h('blockquote', null, h('p', null, 'A pull quote')),
              h('figcaption', null, h('cite', null, 'A Reader'), ', on lines'),
            ),
          ),
        ),
      )
    },
    { props, wide, long },
  )
  await expect(page.locator('.mc-prose')).toBeVisible()
}

const prose = (page: Page) => page.locator('.mc-prose')

test('a Prose is the element asked for and carries its size as a class', async ({
  page,
}) => {
  await mount(page, { size: 'large' })
  await expect(page.locator('article.mc-prose.mc-prose-large')).toHaveCount(1)
  const size = () =>
    prose(page).evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  expect(await size()).toBe(20)
  for (const [value, px] of [
    ['compact', 14],
    ['default', 16],
  ] as const) {
    await mount(page, { size: value })
    expect(await size()).toBe(px)
  }
})

test('its headings are set tighter than its body, at the heading leading', async ({
  page,
}) => {
  await mount(page)
  await expectLeading(prose(page).locator('h2, h3, h4'), 'heading')
})

test('at 1280 px no text block runs past 68ch', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mount(page)
  for (const selector of ['h2', 'p', 'ul', 'blockquote']) {
    const [width, measure] = await prose(page)
      .locator(selector)
      .first()
      .evaluate((el) => {
        const probe = document.createElement('div')
        probe.style.inlineSize = '68ch'
        el.append(probe)
        const measure = probe.getBoundingClientRect().width
        probe.remove()
        return [el.getBoundingClientRect().width, measure] as const
      })
    expect(width, selector).toBeLessThanOrEqual(measure + 0.5)
  }
  expect(
    await prose(page)
      .locator('p')
      .first()
      .evaluate((el) => el.getBoundingClientRect().height),
  ).toBeGreaterThan(60)
})

test('at 375 px a table wider than the screen scrolls inside its own box and the page does not', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await mount(page)
  const table = prose(page).locator('table')
  const [scroll, client] = await table.evaluate((el) => [
    el.scrollWidth,
    el.clientWidth,
  ])
  expect(scroll).toBeGreaterThan(client!)
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375)
})

test('every text role holds 4.5:1 on the background painted under it, in light and dark', async ({
  page,
}) => {
  await mount(page)
  const roles = [
    'p',
    'h2',
    'h3',
    'a',
    'li',
    'blockquote p',
    'figcaption',
    'cite',
    'sup',
    'p code',
    'pre code',
    'th',
    'td',
    'mark',
  ]
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    for (const selector of roles) {
      const role = prose(page).locator(selector).first()
      const ground = await role.evaluate((el) => {
        for (let at: Element | null = el; at; at = at.parentElement) {
          const fill = getComputedStyle(at).backgroundColor
          if (!/^rgba\(.*, 0\)$|^transparent$/.test(fill)) return fill
        }
        return 'white'
      })
      const [ink, fill] = await drawn(role, ['color', ground])
      expect(
        contrast(ink!, fill!),
        `${selector} in ${scheme}`,
      ).toBeGreaterThanOrEqual(4.5)
    }
  }
})

test('a Button link and a Checklist inside a Prose look as they do outside one', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const pair = () => [
      h(ui.Button, { href: '#go' }, 'Go'),
      h(ui.Checklist, {
        items: [
          { label: 'Draft', done: true },
          { label: 'Field', done: false },
        ],
      }),
    ]
    return mount(
      h(
        'main',
        null,
        h('div', { className: 'outside' }, ...pair()),
        h(ui.Prose, null, h('p', null, 'Before'), ...pair()),
      ),
    )
  })
  const props = [
    'color',
    'background-color',
    'text-decoration-line',
    'padding',
    'margin',
    'border',
    'list-style-type',
    'font-weight',
  ]
  const look = (selector: string) =>
    page.locator(selector).evaluateAll(
      (els, props) =>
        els.map((el) => {
          const style = getComputedStyle(el)
          return props.map((p) => style.getPropertyValue(p))
        }),
      props,
    )
  for (const part of ['.mc-button', '.mc-checklist', '.mc-checklist-item']) {
    expect(await look(`.mc-prose ${part}`), part).toEqual(
      await look(`.outside ${part}`),
    )
  }
})

test(
  'axe finds nothing in light or dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await mount(page)
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    }
  },
)

test('its table reads as DataTable’s: row hairlines and no vertical rules, the header in secondary ink at 600, the cells in tabular numerals', async ({
  page,
}) => {
  await mount(page)
  const th = prose(page).locator('th').first()
  const td = prose(page).locator('td').first()
  for (const cell of [th, td]) {
    await expect(cell).toHaveCSS('border-left-style', 'none')
    await expect(cell).toHaveCSS('border-right-style', 'none')
    await expect(cell).toHaveCSS('border-bottom-style', 'solid')
  }
  await expect(th).toHaveCSS('font-weight', '600')
  await expect(th).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  const secondary = await page.evaluate(() => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--mc-ink-secondary)'
    document.body.append(probe)
    const color = getComputedStyle(probe).color
    probe.remove()
    return color
  })
  await expect(th).toHaveCSS('color', secondary)
  await expect(td).toHaveCSS('font-variant-numeric', 'tabular-nums')
})

test('an image reserves its box from its width and height, and narrows to its column keeping its ratio', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'div',
        { style: { width: '200px' } },
        h(
          ui.Prose,
          null,
          h('img', {
            alt: 'A chart',
            width: 800,
            height: 400,
            src: `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"/>')}`,
          }),
        ),
      ),
    )
  })
  await expect(page.locator('img')).toHaveJSProperty('complete', true)
  const { width, height } = (await page.locator('img').boundingBox())!
  expect(width).toBe(200)
  expect(height).toBe(100)
})
