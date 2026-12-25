import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import {
  Timeline,
  type Actor,
  type TimelineEvent,
} from '@metacensus/library-ui'
import { contrast, drawn } from './rules/contrast'
import { expectFadeOnly, expectInstant, stops } from './rules/motion'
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

const byAt = (a: TimelineEvent, b: TimelineEvent) =>
  +new Date(a.at) - +new Date(b.at)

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
const rows = (page: Page) => list(page).locator('.mc-history-row')

/** Stretches the kit's enter and exit, so a check made under load still finds
 *  the animation running. */
const slow = (page: Page) =>
  page.evaluate(() => {
    for (const name of ['--mc-duration-enter', '--mc-duration-exit'])
      document.documentElement.style.setProperty(name, '5s')
  })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test("each event says its actor, act, detail and time in words, a tool's alone says tool", async ({
  page,
}) => {
  await mount(page)
  const items = rows(page)
  await expect(items).toHaveCount(events.length)
  for (const [i, event] of [...events].sort(byAt).entries()) {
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

test("a tool's sentence computes --mc-ink-secondary and a person's --mc-ink, each 4.5:1 or more on --mc-card, in light and dark", async ({
  page,
}) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await mount(page)
    const items = rows(page)
    for (const [i, { actor }] of [...events].sort(byAt).entries()) {
      const [colour, card, ink, secondary] = await drawn(items.nth(i), [
        'color',
        'var(--mc-card)',
        'var(--mc-ink)',
        'var(--mc-ink-secondary)',
      ])
      const said = `${scheme} ${actor.kind}`
      expect(colour, said).toEqual(actor.kind === 'tool' ? secondary : ink)
      expect(contrast(colour!, card!), said).toBeGreaterThanOrEqual(4.5)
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

test('each actor is set medium, not bold: bold is kept for one or two things per view', async ({
  page,
}) => {
  await mount(page, {}, 'auto')
  const weights = await page
    .locator('.mc-actor-name')
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).fontWeight))
  expect(weights.length).toBeGreaterThan(1)
  expect(new Set(weights)).toEqual(new Set(['500']))
})

test('each day is a list named by its label, its rows under it, and every mark is centred on one rail', async ({
  page,
}) => {
  await mount(page, { now: new Date('2026-12-02T15:00:00Z') })
  for (const [day, count] of [
    ['Monday', 1],
    ['Yesterday', 1],
    ['Today', 1],
  ] as const)
    await expect(
      list(page)
        .getByRole('list', { name: day, exact: true })
        .getByRole('listitem'),
    ).toHaveCount(count)
  const { rail, marks, pills } = await list(page).evaluate((el) => {
    const box = el.getBoundingClientRect()
    const before = getComputedStyle(el, '::before')
    const centre = (r: DOMRect) => r.left + r.width / 2
    return {
      rail: box.left + parseFloat(before.left) + parseFloat(before.width) / 2,
      marks: [...el.querySelectorAll('.mc-history-mark')].map((m) => {
        const r = m.getBoundingClientRect()
        return { x: centre(r), size: [r.width, r.height] }
      }),
      pills: [...el.querySelectorAll('.mc-history-date')].map((p) =>
        p.getBoundingClientRect(),
      ),
    }
  })
  expect(marks).toHaveLength(3)
  for (const { x, size } of marks) {
    expect(x).toBeCloseTo(rail, 0)
    expect(size).toEqual([24, 24])
  }
  for (const pill of pills) {
    expect(pill.left).toBeLessThan(rail)
    expect(pill.right).toBeGreaterThan(rail)
  }
  const shapes = await list(page)
    .locator('.mc-history-mark > *')
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).borderRadius))
  // The tool's event first, then the two people's.
  expect(shapes).toEqual(['4px', '50%', '50%'])
})

test('one actor’s events within 10 minutes share one mark, the later ones a dot, each still said whole', async ({
  page,
}) => {
  await mount(page, {
    events: [
      {
        id: 'a',
        at: '2026-12-01T10:00:00Z',
        actor: example,
        act: 'edited the dose',
      },
      {
        id: 'b',
        at: '2026-12-01T10:06:00Z',
        actor: example,
        act: 'edited the cohort',
      },
      {
        id: 'c',
        at: '2026-12-01T10:30:00Z',
        actor: example,
        act: 'edited the arm',
      },
    ],
  })
  const items = rows(page)
  await expect(items.nth(1)).toHaveAttribute('data-run', '')
  await expect(items.nth(2)).not.toHaveAttribute('data-run')
  await expect(items.nth(1).locator('.mc-person-mark')).toHaveCount(0)
  await expectSaidInWords(items.nth(1), ['A. Example', 'edited the cohort'])
  await expect(items.nth(1).locator('.mc-visually-hidden')).toHaveText(
    'A. Example ',
  )
  const dot = await items
    .nth(1)
    .locator('.mc-history-mark')
    .evaluate((el) => {
      const style = getComputedStyle(el, '::before')
      return [style.width, style.height, style.borderRadius]
    })
  expect(dot).toEqual(['6px', '6px', '50%'])
})

test('folded, it shows the most recent events and a disclosure at its old end that shows the rest in place and focuses the first', async ({
  page,
}) => {
  for (const order of ['oldest', 'newest'] as const) {
    await mount(page, { collapseAfter: 1, order })
    await expect(rows(page).filter({ visible: true })).toHaveCount(1)
    await expect(rows(page).filter({ visible: true })).toContainText(
      'commented on the dose',
    )
    const more = page.getByText('Show 2 earlier events')
    const ends = await page
      .locator('.mc-timeline')
      .evaluate((el) => [...el.children].map((child) => child.tagName))
    expect(ends, order).toEqual(
      order === 'oldest' ? ['DETAILS', 'OL'] : ['OL', 'DETAILS'],
    )
    await more.click()
    await expect(rows(page).filter({ visible: true })).toHaveCount(3)
    await expect(more).toBeHidden()
    const first =
      order === 'oldest' ? 'extracted 6 values' : 'answered the task'
    await expect(rows(page).filter({ hasText: first })).toBeFocused()
  }
})

test('the folded events show with no script', async ({ page }) => {
  await page.evaluate(
    (html) => {
      document.getElementById('root')!.innerHTML = html
    },
    renderToString(
      createElement(Timeline, { label: 'History', events, collapseAfter: 1 }),
    ),
  )
  await expect(rows(page).filter({ visible: true })).toHaveCount(1)
  await page.getByText('Show 2 earlier events').click()
  await expect(rows(page).filter({ visible: true })).toHaveCount(3)
})

test('an event added after mount rises in, the first render is still, and the rise is a fade under reduced motion and at once after a key', async ({
  page,
}) => {
  await mount(page)
  expect(
    await list(page).evaluate(
      (el) => el.getAnimations({ subtree: true }).length,
    ),
  ).toBe(0)
  const add = (id: string) =>
    mount(page, {
      events: [
        ...events,
        {
          id,
          at: '2026-12-03T09:00:00Z',
          actor: example,
          act: `added ${id}`,
        },
      ],
    })
  await slow(page)
  await add('one')
  const added = rows(page).filter({ hasText: 'added one' })
  await expect(added).toHaveClass(/mc-rise/)
  await stops(page, async () => {
    await mount(page)
    await add('two')
    await expectFadeOnly(rows(page).filter({ hasText: 'added two' }))
  })
  await mount(page)
  await page.evaluate(() => (document.documentElement.dataset.mcInput = 'key'))
  await add('three')
  await expectInstant(rows(page).filter({ hasText: 'added three' }))
  await page.evaluate(() => delete document.documentElement.dataset.mcInput)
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
