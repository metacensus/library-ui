import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import {
  Timeline,
  type Actor,
  type TimelineEvent,
} from '@metacensus/library-ui'
import { expectSaidInWords } from './rules/words'

const extractor: Actor = { kind: 'tool', name: 'extractor v3' }
const example: Actor = { kind: 'person', name: 'A. Example' }

const events: TimelineEvent[] = [
  {
    id: 'answered',
    at: '2026-12-01T10:40:00Z',
    actor: example,
    act: 'answered the task',
    detail: 'Dose: 46%, from 42%',
  },
  {
    id: 'extracted',
    at: '2026-11-30T08:12:00Z',
    actor: extractor,
    act: 'extracted 6 values from the paper',
    detail: 'Read from page 4',
  },
  {
    id: 'commented',
    at: '2026-12-02T09:05:00Z',
    actor: { kind: 'person', name: 'B. Sample' },
    act: 'commented on the dose',
    detail: 'Read the thread',
  },
]

type Props = Partial<Parameters<typeof Timeline>[0]>

const mount = (page: Page, props: Props = {}, width = '40rem') =>
  page.evaluate(
    ({ events, props, width }) => {
      const { ui, h, mount } = window.harness
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Timeline'),
          h(
            'div',
            {
              style: {
                width,
                background: 'var(--mc-card)',
                padding: '0.5rem',
              },
            },
            h(ui.Timeline, {
              label: 'History',
              events: events.map((event) =>
                event.detail === 'Read the thread'
                  ? {
                      ...event,
                      act: h('a', { href: '#thread' }, event.act),
                      detail: h('a', { href: '#thread' }, event.detail),
                    }
                  : event,
              ),
              ...props,
            }),
          ),
          h('p', { id: 'thread' }, 'The thread'),
        ),
      )
    },
    { events, props, width },
  )

const list = (page: Page) => page.getByRole('list', { name: 'History' })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test("each event says its actor, act, detail and time in words, a tool's alone says tool", async ({
  page,
}) => {
  await mount(page)
  const items = list(page).getByRole('listitem')
  await expect(items).toHaveCount(events.length)
  const ordered = [...events].sort((a, b) => +new Date(a.at) - +new Date(b.at))
  for (const [i, event] of ordered.entries()) {
    const item = items.nth(i)
    const isTool = event.actor.kind === 'tool'
    await expectSaidInWords(item, [
      event.actor.name,
      event.act as string,
      event.detail as string,
    ])
    const spoken = await item.ariaSnapshot()
    expect(/\btool\b/.test(spoken), spoken).toBe(isTool)
    expect(spoken).not.toMatch(/\p{S}/u)
    await expect(item.locator('time')).toHaveAttribute(
      'datetime',
      new Date(event.at).toISOString(),
    )
  }
})

test('the same props give the same text on the server and in the browser', async ({
  page,
}) => {
  for (const props of [
    {},
    { order: 'newest' as const },
    { timeZone: 'Asia/Tokyo' },
    { now: new Date('2026-12-02T15:00:00Z') },
  ]) {
    await page.evaluate(
      (html) => {
        document.getElementById('root')!.innerHTML = html
      },
      renderToString(
        createElement(Timeline, { label: 'History', events, ...props }),
      ),
    )
    const server = await page.locator('#root').textContent()
    await mount(page, props)
    await expect(page.locator('.mc-timeline')).toHaveText(server!)
  }
})

/** A sentence's colour and its card's, each painted to a pixel so that any
 *  colour syntax the engine returns reads as sRGB. */
const ratio = (sentence: Locator) =>
  sentence.evaluate((el) => {
    const pixel = (css: string) => {
      const ctx = document.createElement('canvas').getContext('2d', {
        willReadFrequently: true,
      })!
      ctx.fillStyle = css
      ctx.fillRect(0, 0, 1, 1)
      return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((v) => {
        const c = v / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      }) as [number, number, number]
    }
    const luminance = ([r, g, b]: [number, number, number]) =>
      0.2126 * r + 0.7152 * g + 0.0722 * b
    const probe = (property: 'color' | 'backgroundColor', token: string) => {
      const span = document.createElement('span')
      span.style[property] = `var(${token})`
      document.body.append(span)
      const value = getComputedStyle(span)[property]
      span.remove()
      return value
    }
    const colour = getComputedStyle(el).color
    const [text, card] = [colour, probe('backgroundColor', '--mc-card')].map(
      (css) => luminance(pixel(css)),
    )
    return {
      colour,
      ink: probe('color', '--mc-ink'),
      secondary: probe('color', '--mc-ink-secondary'),
      ratio: (Math.max(text!, card!) + 0.05) / (Math.min(text!, card!) + 0.05),
    }
  })

test("a tool's sentence computes --mc-ink-secondary and a person's --mc-ink, each 4.5:1 or more on --mc-card, in light and dark", async ({
  page,
}) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await mount(page)
    const items = list(page).getByRole('listitem')
    for (const [i, kind] of (['tool', 'person', 'person'] as const).entries()) {
      const {
        colour,
        ink,
        secondary,
        ratio: contrast,
      } = await ratio(items.nth(i))
      expect(colour, `${scheme} ${kind}`).toBe(
        kind === 'tool' ? secondary : ink,
      )
      expect(contrast, `${scheme} ${kind}`).toBeGreaterThanOrEqual(4.5)
    }
  }
})

test('no button or input: the only Tab stops are the links passed in act or detail', async ({
  page,
  browserName,
}) => {
  await mount(page)
  await expect(
    list(page).locator('button, input, select, textarea'),
  ).toHaveCount(0)
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  const links = list(page).getByRole('link')
  await expect(links).toHaveCount(2)
  await page.locator('h1').evaluate((el) => {
    el.tabIndex = -1
    el.focus()
  })
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press(tab)
    await expect(links.nth(i)).toBeFocused()
  }
  await page.keyboard.press(tab)
  await expect(list(page).locator(':focus')).toHaveCount(0)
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

test('axe finds nothing in light or dark', async ({ page }) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await mount(page)
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations, scheme).toEqual([])
  }
})
