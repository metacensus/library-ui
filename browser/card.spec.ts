import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { baselines } from './rules/baseline'
import { expectLeading } from './rules/leading'
import { expectWidePadding } from './rules/pad'

/** Compile-only: the three modes exclude one another, and the level is the page's. */
export function typeChecks(ui: typeof window.harness.ui) {
  // @ts-expect-error a link cannot fold
  ui.Card({ title: 'T', level: 3, href: '/t', collapsible: true })
  // @ts-expect-error only a link is current
  ui.Card({ title: 'T', level: 3, current: true })
  // @ts-expect-error a card never guesses its level
  ui.Card({ title: 'T' })
}

type Mode = 'plain' | 'link' | 'collapsible'

/** Mounts one card in `mode` with every slot filled, in a box `width` wide. */
const mount = (
  page: Page,
  mode: Mode,
  { width = '32rem', current = false, open = false } = {},
) =>
  page.evaluate(
    ({ mode, width, current, open }) => {
      const { ui, h, mount } = window.harness
      window.calls = []
      const modes = {
        plain: {},
        link: { href: '#followed', current },
        collapsible: {
          collapsible: true,
          foldedSummary: 'Folded summary',
          defaultOpen: open,
          onOpenChange: (open: boolean) => window.calls.push([open]),
        },
      } as const
      return mount(
        h(
          'main',
          { style: { width } },
          h('h1', null, 'Cards'),
          h(
            ui.Card,
            {
              title: 'Wave 3 household survey',
              level: 2,
              meta: 'Ada, 2 days ago',
              status: h(ui.StatusChip, {
                tone: 'progress',
                children: 'In progress',
              }),
              tags: h(ui.Chip, { id: 'tag' }, 'Survey'),
              actions: [
                h(
                  ui.Button,
                  {
                    key: 'assign',
                    variant: 'secondary',
                    onClick: () => window.calls.push(['assign']),
                  },
                  'Assign to me',
                ),
                h(ui.Button, { key: 'share', variant: 'text' }, 'Share'),
              ],
              ...modes[mode],
            },
            h('p', null, 'Card body'),
          ),
        ),
      )
    },
    { mode, width, current, open },
  )

/** The outline style the card's box computes: its focus ring, or none. */
const ring = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => getComputedStyle(el).outlineStyle)
const body = (page: Page) => page.getByText('Card body')
const details = (page: Page) => page.locator('details.mc-card-box')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test.describe('a link card', () => {
  test('a click outside its actions follows the link, a Chip included', async ({
    page,
  }) => {
    // The stretched link covers the Chip and the body, so the click goes to a point, not an element.
    for (const target of [page.locator('#tag'), body(page)]) {
      await page.goto('/')
      await mount(page, 'link')
      const { x, y, width, height } = (await target.boundingBox())!
      await page.mouse.click(x + width / 2, y + height / 2)
      await expect(page).toHaveURL(/#followed$/)
    }
  })

  test('a click on an action fires it and does not navigate', async ({
    page,
  }) => {
    await mount(page, 'link')
    await page.getByRole('button', { name: 'Assign to me' }).click()
    expect(await page.evaluate(() => window.calls)).toEqual([['assign']])
    await expect(page).not.toHaveURL(/#followed$/)
  })

  test('Tab reaches the link, then each action', async ({
    page,
    browserName,
  }) => {
    // WebKit tabs to buttons and links only with Alt.
    const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
    await mount(page, 'link')
    await page.locator('h1').evaluate((h1) => {
      h1.tabIndex = -1
      h1.focus()
    })
    const first = page.getByRole('link', { name: 'Wave 3 household survey' })
    for (const target of [
      first,
      page.getByRole('button', { name: 'Assign to me' }),
      page.getByRole('button', { name: 'Share' }),
    ]) {
      await page.keyboard.press(tab)
      await expect(target).toBeFocused()
      if (target === first)
        expect(await ring(page, '.mc-card-box')).not.toBe('none')
    }
  })

  test('current says page and leaves the width as it was', async ({ page }) => {
    await mount(page, 'link')
    const link = page.locator('.mc-card-link')
    await expect(link).not.toHaveAttribute('aria-current')
    const before = (await page.locator('.mc-card-box').boundingBox())!.width
    await mount(page, 'link', { current: true })
    await expect(link).toHaveAttribute('aria-current', 'page')
    expect((await page.locator('.mc-card-box').boundingBox())!.width).toBe(
      before,
    )
  })
})

test('under forced colours the current card keeps a mark, and its width', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'forced colours are emulated in Chromium',
  )
  await page.emulateMedia({ forcedColors: 'active' })
  await mount(page, 'link')
  const before = (await page.locator('.mc-card-box').boundingBox())!.width
  expect(await ring(page, '.mc-card-box')).toBe('none')
  await mount(page, 'link', { current: true })
  expect(await ring(page, '.mc-card-box')).not.toBe('none')
  expect((await page.locator('.mc-card-box').boundingBox())!.width).toBe(before)
})

test.describe('a collapsible card', () => {
  test('Enter and Space toggle it, and onOpenChange reports each', async ({
    page,
  }) => {
    await mount(page, 'collapsible')
    await page.locator('summary').focus()
    await page.keyboard.press('Enter')
    await expect(details(page)).toHaveJSProperty('open', true)
    await expect.poll(() => page.evaluate(() => window.calls.length)).toBe(1)
    expect(await ring(page, 'details')).not.toBe('none')
    await page.keyboard.press('Space')
    await expect(details(page)).toHaveJSProperty('open', false)
    await expect.poll(() => page.evaluate(() => window.calls.length)).toBe(2)
    await page.locator('summary').click()
    await expect(details(page)).toHaveJSProperty('open', true)
    // Toggle fires on a later task; the poll waits for the last.
    await expect
      .poll(() => page.evaluate(() => window.calls))
      .toEqual([[true], [false], [true]])
  })

  test('the folded summary shows only while folded, and the body only while open', async ({
    page,
  }) => {
    await mount(page, 'collapsible')
    await expect(page.getByText('Folded summary')).toBeVisible()
    await expect(body(page)).toBeHidden()
    await expect(
      page.getByRole('button', { name: 'Assign to me' }),
    ).toBeHidden()
    await page.locator('summary').click()
    await expect(page.getByText('Folded summary')).toBeHidden()
    await expect(body(page)).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Assign to me' }),
    ).toBeVisible()
  })

  test('two cards sharing a name never stand open together', async ({
    page,
  }) => {
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      const card = (title: string) =>
        h(
          ui.Card,
          { title, level: 2, collapsible: true, name: 'group' },
          h('p', null, `${title} body`),
        )
      return mount(h('main', null, card('First'), card('Second')))
    })
    const [first, second] = [details(page).first(), details(page).last()]
    await first.locator('summary').click()
    await expect(first).toHaveJSProperty('open', true)
    await second.locator('summary').click()
    await expect(second).toHaveJSProperty('open', true)
    await expect(first).toHaveJSProperty('open', false)
  })

  test('print shows a folded card’s body and hides the marker', async ({
    page,
  }) => {
    await mount(page, 'collapsible')
    await page.emulateMedia({ media: 'print' })
    await expect(body(page)).toBeVisible()
    await expect(page.locator('.mc-card-marker')).toBeHidden()
  })

  test('the marker is a drawn icon, and reduced motion stops its turn', async ({
    page,
  }) => {
    await mount(page, 'collapsible')
    const marker = page.locator('summary svg.mc-icon.mc-card-marker')
    await expect(marker).toHaveAttribute('aria-hidden', 'true')
    const duration = () =>
      marker.evaluate((el) => getComputedStyle(el).transitionDuration)
    expect(await duration()).not.toBe('0s')
    await page.evaluate(() => document.documentElement.classList.add('still'))
    expect(await duration()).toBe('0s')
    await page.evaluate(() =>
      document.documentElement.classList.remove('still'),
    )
    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect(await duration()).toBe('0s')
  })

  test('the summary holds the title as a heading at its level', async ({
    page,
  }) => {
    await mount(page, 'collapsible')
    await expect(
      page.locator('summary').getByRole('heading', { level: 2 }),
    ).toHaveAccessibleName('Wave 3 household survey')
    await expect(page.locator('details')).toMatchAriaSnapshot(`
      - group:
        - heading "Wave 3 household survey" [level=2]
    `)
  })
})

test.describe('with JS disabled', () => {
  test.use({
    javaScriptEnabled: false,
    baseURL: `http://localhost:${Number(process.env.HARNESS_PORT ?? 5919) + 1}`,
  })

  test('a click on the server-rendered card opens it', async ({ page }) => {
    await page.goto('/card/')
    await expect(page.getByText('Detail', { exact: true })).toBeHidden()
    await page.locator('summary').click()
    await expect(page.getByText('Detail', { exact: true })).toBeVisible()
  })
})

test('each card pads its sides about twice its top and bottom; a collapsible card’s body lines up with its head', async ({
  page,
}) => {
  for (const mode of ['plain', 'link'] as const) {
    await mount(page, mode)
    await expectWidePadding(page.locator('.mc-card-box'))
  }
  await mount(page, 'collapsible', { open: true })
  const side = await expectWidePadding(page.locator('.mc-card-head'))
  await expect(page.locator('.mc-card-content')).toHaveCSS(
    'padding-left',
    `${side}px`,
  )
})

test('its title is set at the heading leading', async ({ page }) => {
  await mount(page, 'plain')
  await expectLeading(page.locator('.mc-card-title'), 'heading')
})

test('from 24rem of card the title and its status slot share a baseline', async ({
  page,
}) => {
  await mount(page, 'plain', { width: '32rem' })
  const [title, status] = await baselines(page, [
    '.mc-card-title',
    'line:.mc-card-status',
  ])
  expect(Math.abs(title! - status!)).toBeLessThan(1)
})

test('under 24rem of card the status sits under the title, and at 24rem beside it', async ({
  page,
}) => {
  for (const [width, beside] of [
    ['23.9rem', false],
    ['24rem', true],
  ] as const) {
    await mount(page, 'plain', { width })
    const title = (await page.locator('.mc-card-title').boundingBox())!
    const status = (await page.locator('.mc-card-status').boundingBox())!
    expect(status.y >= title.y + title.height, width).toBe(!beside)
    expect(status.x > title.x, width).toBe(beside)
  }
})

for (const [mode, open] of [
  ['plain', false],
  ['link', false],
  ['link', true],
  ['collapsible', false],
  ['collapsible', true],
] as const)
  test(`axe finds nothing in a ${mode === 'link' && open ? 'current link' : mode}${mode === 'collapsible' ? (open ? ', open' : ', folded') : ''} card, light or dark`, async ({
    page,
  }) => {
    await mount(page, mode, { open, current: open })
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      expect(
        (await new AxeBuilder({ page }).analyze()).violations,
        scheme,
      ).toEqual([])
    }
  })
