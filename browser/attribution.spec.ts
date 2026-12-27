import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import {
  Attribution,
  type Actor,
  type AttributionStep,
} from '@metacensus/library-ui'
import { expectSaidInWords } from './rules/words'

const extractor: Actor = { kind: 'tool', name: 'extractor v3' }

const steps: AttributionStep[] = [
  {
    kind: 'made',
    actor: extractor,
    at: '2026-11-30T08:12:00Z',
    verb: 'Extracted',
    value: '42%',
  },
  {
    kind: 'checked',
    actor: { kind: 'person', name: 'B. Sample' },
    at: '2026-12-01T09:00:00Z',
    value: '42%',
  },
  {
    kind: 'changed',
    actor: { kind: 'person', name: 'A. Example' },
    at: '2026-12-01T10:40:00Z',
    value: '46%',
  },
]

const said = [
  ['Extracted', 'extractor v3', '42%', '30 Nov 2026'],
  ['Checked', 'B. Sample', '42%', '1 Dec 2026, 09:00 UTC'],
  ['Changed', 'A. Example', '46%', '1 Dec 2026, 10:40 UTC'],
]

const FLAG_WORDS =
  /A person changed a tool's value|Checked before the last change/

type Props = Partial<Parameters<typeof Attribution>[0]>

const mount = (page: Page, props: Props = {}, width = '40rem') =>
  page.evaluate(
    ({ steps, props, width }) => {
      const { ui, h, mount } = window.harness
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Attribution'),
          h(
            'div',
            { style: { width } },
            h(ui.Attribution, { steps, ...props }),
          ),
        ),
      )
    },
    { steps, props, width },
  )

const chain = (page: Page) =>
  page.getByRole('list', { name: 'Where this value came from' })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test("each step says its verb, value, actor and time in words, a tool's alone says tool, and none says a symbol", async ({
  page,
}) => {
  await mount(page)
  const items = chain(page).getByRole('listitem')
  await expect(items).toHaveCount(said.length)
  for (const [i, words] of said.entries()) {
    const item = items.nth(i)
    const isTool = steps[i]!.actor.kind === 'tool'
    await expectSaidInWords(item, isTool ? [...words, 'tool'] : words)
    // A flag's words are its own, said after the step's.
    const spoken = (await item.ariaSnapshot()).replace(FLAG_WORDS, '')
    expect(/\btool\b/.test(spoken), spoken).toBe(isTool)
    expect(spoken).not.toMatch(/\p{S}/u)
    await expect(item.locator('time')).toHaveAttribute(
      'datetime',
      new Date(steps[i]!.at).toISOString(),
    )
  }
  await expect(page.locator('.mc-attribution-flags')).toHaveCount(0)
  await expect(items.locator('.mc-status-chip')).toHaveText([
    'Checked before the last change',
    "A person changed a tool's value",
  ])
  await expect(items.nth(1).locator('.mc-status-chip')).toHaveText(
    'Checked before the last change',
  )
  await expect(items.nth(2).locator('.mc-status-chip')).toHaveText(
    "A person changed a tool's value",
  )
})

test('the same props give the same text on the server and in the browser', async ({
  page,
}) => {
  for (const props of [
    {},
    { timeZone: 'Asia/Tokyo' },
    { timeZone: 'America/New_York' },
    { now: new Date('2026-12-02T15:00:00Z') },
  ]) {
    await page.evaluate(
      (html) => {
        document.getElementById('root')!.innerHTML = html
      },
      renderToString(createElement(Attribution, { steps, ...props })),
    )
    const server = await page.locator('#root').textContent()
    await mount(page, props)
    await expect(page.locator('.mc-attribution')).toHaveText(server!)
  }
})

const lines = (page: Page) =>
  chain(page)
    .getByRole('listitem')
    .evaluateAll((items) =>
      items.map((item) => item.getBoundingClientRect().top),
    )

test('below 30rem of its own width the steps stack one per line, and in a row above', async ({
  page,
}) => {
  await mount(page, {}, '29rem')
  const stacked = await lines(page)
  expect(new Set(stacked).size).toBe(steps.length)
  await mount(page, { steps: steps.slice(0, 2) }, '60rem')
  const row = await lines(page)
  expect(new Set(row).size).toBe(1)
})

test('each actor is set medium; the current value alone is 600 in ink, the earlier ones regular in secondary ink', async ({
  page,
}) => {
  await mount(page, {}, 'auto')
  const weights = await page
    .locator('.mc-actor-name')
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).fontWeight))
  expect(new Set(weights)).toEqual(new Set(['500']))
  const values = await page
    .locator('.mc-attribution-value')
    .evaluateAll((els) => {
      const probe = (color: string) => {
        const span = document.createElement('span')
        span.style.color = color
        document.body.append(span)
        const said = getComputedStyle(span).color
        span.remove()
        return said
      }
      const ink = probe('var(--mc-ink)')
      const secondary = probe('var(--mc-ink-secondary)')
      return els.map((el) => {
        const style = getComputedStyle(el)
        return `${style.fontWeight} ${style.color === ink ? 'ink' : style.color === secondary ? 'secondary' : style.color}`
      })
    })
  expect(values).toEqual(['400 secondary', '400 secondary', '600 ink'])
})

test('at 375px the page does not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await mount(page, {}, 'auto')
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(scroll).toBeLessThanOrEqual(client)
})

test(
  'axe finds nothing in light or dark, stacked or in a row',
  { tag: '@chromium-only' },
  async ({ page }) => {
    for (const width of ['20rem', '60rem'])
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme })
        await mount(page, {}, width)
        const { violations } = await new AxeBuilder({ page }).analyze()
        expect(violations, `${scheme} at ${width}`).toEqual([])
      }
  },
)
