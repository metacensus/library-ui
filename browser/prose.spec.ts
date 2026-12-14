import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { contrast, drawn } from './rules/contrast'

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

test('every text role holds 4.5:1 on what it sits on, in light and dark', async ({
  page,
}) => {
  await mount(page)
  const roles = [
    ['p', 'var(--mc-ground)'],
    ['h2', 'var(--mc-ground)'],
    ['h3', 'var(--mc-ground)'],
    ['a', 'var(--mc-ground)'],
    ['li', 'var(--mc-ground)'],
    ['blockquote p', 'var(--mc-ground)'],
    ['figcaption', 'var(--mc-ground)'],
    ['cite', 'var(--mc-ground)'],
    ['sup', 'var(--mc-ground)'],
    ['p code', 'var(--mc-surface)'],
    ['pre code', 'var(--mc-surface)'],
    ['th', 'var(--mc-surface)'],
    ['td', 'var(--mc-ground)'],
    ['mark', 'var(--mc-tint-gold-fill)'],
  ] as const
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    for (const [selector, ground] of roles) {
      const [ink, fill] = await drawn(prose(page).locator(selector).first(), [
        'color',
        ground,
      ])
      expect(
        contrast(ink!, fill!),
        `${selector} in ${scheme}`,
      ).toBeGreaterThanOrEqual(4.5)
    }
  }
})

test('axe finds nothing in light or dark', async ({ page }) => {
  await mount(page)
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
})
