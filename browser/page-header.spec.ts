import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { baselines } from './rules/baseline'

const mount = async (page: Page, width?: string, wide = false) => {
  await page.goto('/')
  await page.evaluate(
    ([width, wide]) => {
      const { ui, h, mount } = window.harness
      const header = h(ui.PageHeader, {
        title: 'Severe toxicity by genotype',
        breadcrumb: [
          { href: '#studies', label: 'Studies' },
          { href: '#task-list', label: 'Tasks' },
        ],
        status: h(ui.Chip, { family: 'blue' }, 'In review'),
        description:
          'Check each genotype group against the paper before you approve.',
        actions: wide
          ? [
              h(ui.StatusLine, {
                key: 's',
                state: 'done',
                children: 'Saved 2 minutes ago.',
              }),
              h(
                ui.Button,
                { key: 'a', variant: 'secondary', href: '#share' },
                'Share',
              ),
              h(ui.Button, { key: 'p', href: '#approve' }, 'Approve'),
              h('span', { key: 'c' }, '3 of 12 checked'),
            ]
          : [
              h(
                ui.Button,
                { key: 'a', variant: 'secondary', href: '#share' },
                'Share',
              ),
              h(ui.Menu, {
                key: 'm',
                trigger: 'More',
                items: [{ id: 'archive', label: 'Archive' }],
              }),
              h(ui.Button, { key: 'p', href: '#approve' }, 'Approve'),
            ],
      })
      return mount(
        h(
          'main',
          null,
          width ? h('div', { style: { width } }, header) : header,
          h('a', { href: '#after' }, 'After'),
        ),
      )
    },
    [width, wide] as const,
  )
  await expect(page.locator('.mc-page-header')).toBeVisible()
}

const top = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => el.getBoundingClientRect().top)
const bottom = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => el.getBoundingClientRect().bottom)

test('inside main it adds no banner landmark and one heading', async ({
  page,
}) => {
  await mount(page)
  await expect(page.getByRole('banner')).toHaveCount(0)
  await expect(page.getByRole('heading')).toHaveCount(1)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Severe toxicity by genotype',
  )
  const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' })
  await expect(crumbs.getByRole('link')).toHaveText(['Studies', 'Tasks'])
})

test('Tab moves through the crumbs, then the actions, in order', async ({
  page,
  browserName,
}) => {
  // WebKit tabs to links and buttons only with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await mount(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  for (const name of [
    'Studies',
    'Tasks',
    'Share',
    'More',
    'Approve',
    'After',
  ]) {
    await page.keyboard.press(tab)
    await expect(page.locator(':focus'), `${name} takes focus`).toContainText(
      name,
    )
  }
})

test('at 1280 px the status sits beside the title and the actions beside the description', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mount(page)
  const h1 = '.mc-page-header h1'
  expect(await top(page, '.mc-chip')).toBeLessThan(await bottom(page, h1))
  expect(await top(page, '.mc-page-header-actions')).toBeLessThan(
    await bottom(page, '.mc-page-header-description'),
  )
})

test('at 1280 px the title and its status share a baseline', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mount(page)
  const [title, status] = await baselines(page, [
    '.mc-page-header h1',
    '.mc-page-header .mc-chip',
  ])
  expect(Math.abs(title! - status!)).toBeLessThan(1)
})

test('in a 30rem wrapper the actions wrap under the description and the status under the title', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mount(page, '30rem')
  expect(await top(page, '.mc-chip')).toBeGreaterThanOrEqual(
    await bottom(page, '.mc-page-header h1'),
  )
  expect(await top(page, '.mc-page-header-actions')).toBeGreaterThanOrEqual(
    await bottom(page, '.mc-page-header-description'),
  )
})

test('at 375 px the actions wrap under the description and the page does not scroll sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await mount(page)
  expect(await top(page, '.mc-page-header-actions')).toBeGreaterThanOrEqual(
    await bottom(page, '.mc-page-header-description'),
  )
  const [scroll, client] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ])
  expect(scroll).toBeLessThanOrEqual(client)
})

const overflow = (page: Page) =>
  page.evaluate(() => {
    const header = document.querySelector('.mc-page-header')!
    const root = document.documentElement
    return {
      header: header.scrollWidth - header.clientWidth,
      page: root.scrollWidth - root.clientWidth,
    }
  })

test('in a 40rem wrapper, actions too wide to sit beside the title wrap under it and nothing overflows', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mount(page, '40rem', true)
  expect(await top(page, '.mc-page-header-actions')).toBeGreaterThanOrEqual(
    await bottom(page, '.mc-page-header-titles'),
  )
  const { header, page: sideways } = await overflow(page)
  expect(header).toBeLessThanOrEqual(0)
  expect(sideways).toBeLessThanOrEqual(0)
})

test('at 1280 px wide actions sit beside the title and nothing overflows', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mount(page, undefined, true)
  expect(await top(page, '.mc-page-header-actions')).toBeLessThan(
    await bottom(page, '.mc-page-header-titles'),
  )
  const { header, page: sideways } = await overflow(page)
  expect(header).toBeLessThanOrEqual(0)
  expect(sideways).toBeLessThanOrEqual(0)
})

test(
  'axe finds nothing in light or dark, every slot filled',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await mount(page)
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
  },
)
