import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Button, Rail, SectionShell } from '@metacensus/library-ui'
import { expectSteadyWidth, withRealBold } from './rules/steady.js'
import { expectSaidInWords } from './rules/words'
import { landed } from './rules/motion'
import { focusByKeyboard } from './rules/ring'

const numbered = (count: number, label: string) =>
  Array.from({ length: count }, (_, i) => ({
    href: `#${label.toLowerCase()}-${i + 1}`,
    label: `${label} ${i + 1}`,
    current: i === 1,
  }))

/** The shell as a server renders it, served whole so it loads with or without JS. */
const serve = (page: Page, { sections = 8, links = 3 } = {}) =>
  page.route('/shell', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Shell</title><link rel="stylesheet" href="/harness.css"><style>body{margin:0;background:var(--mc-ground);color:var(--mc-ink)}</style></head><body>${renderToStaticMarkup(
        h(
          SectionShell,
          {
            rail: h(Rail, {
              sections: numbered(sections, 'Section'),
              footer: h(Button, { variant: 'secondary' }, 'Theme'),
            }),
            label: 'People',
            links: numbered(links, 'Directory page'),
          },
          h('h1', null, 'People'),
          h('p', { style: { height: '3000px' } }, 'A tall section.'),
          h('a', { href: '#end' }, 'Content link'),
        ),
      )}</body></html>`,
    }),
  )

const open = async (page: Page, size = { width: 1280, height: 800 }) => {
  await page.setViewportSize(size)
  await page.goto('/shell')
}

const box = async (page: Page, selector: string) =>
  (await page.locator(selector).boundingBox())!

test.beforeEach(({ page }) => serve(page))

test('at 1280 px the rail sits left of main with every section shown, and sticks as the page scrolls', async ({
  page,
}) => {
  await open(page)
  const rail = await box(page, '.mc-rail')
  expect(rail.x + rail.width).toBeLessThanOrEqual((await box(page, 'main')).x)
  for (const link of await page.locator('.mc-rail-links a').all())
    await expect(link).toBeVisible()
  await expect(page.locator('.mc-nav-menu')).toBeHidden()
  await page.evaluate(() => window.scrollTo(0, 1000))
  expect((await box(page, '.mc-rail-panel')).y).toBe(0)
})

test('at 375 px the rail folds above main under a toggle naming the current section, which shows its links and footer in flow', async ({
  page,
}) => {
  await serve(page, { links: 12 })
  await open(page, { width: 375, height: 800 })
  const before = await box(page, 'main')
  const rail = await box(page, '.mc-rail')
  expect(rail.y + rail.height).toBeLessThanOrEqual(before.y)
  await expect(page.locator('.mc-rail-links')).toBeHidden()
  await page.locator('.mc-nav-menu').click()
  await expect(page.locator('.mc-rail-links')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Theme' })).toBeVisible()
  expect((await box(page, 'main')).y).toBeGreaterThan(before.y)
  const scroll = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(scroll.width).toBeLessThanOrEqual(scroll.client)
})

test.describe('with JS disabled', () => {
  test.use({ javaScriptEnabled: false })

  test('at 375 px the toggle shows the links', async ({ page }) => {
    await open(page, { width: 375, height: 800 })
    await expect(page.locator('.mc-rail-links')).toBeHidden()
    await page.locator('.mc-nav-menu').click()
    await expect(page.locator('.mc-rail-links')).toBeVisible()
  })
})

const ring = (page: Page, selector = ':focus') =>
  page
    .locator(selector)
    .evaluate((el) => [
      getComputedStyle(el).outlineStyle,
      getComputedStyle(el).outlineWidth,
    ])

test('Space opens and closes the panel, Enter follows a section, and both show a ring', async ({
  page,
}) => {
  await open(page, { width: 375, height: 800 })
  const toggle = page.getByRole('checkbox', { name: 'Sections: Section 2' })
  const links = page.locator('.mc-rail-links')
  await focusByKeyboard(toggle)
  expect(await ring(page, '.mc-nav-menu')).toEqual(['solid', '2px'])
  await page.keyboard.press('Space')
  await expect(links).toBeVisible()
  await page.keyboard.press('Space')
  await expect(links).toBeHidden()

  await page.setViewportSize({ width: 1280, height: 800 })
  await focusByKeyboard(links.getByRole('link', { name: 'Section 3' }))
  expect(await ring(page)).toEqual(['solid', '2px'])
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#section-3$/)
})

test('Tab runs the toggle, the sections, the footer, the section links, then the content', async ({
  page,
  browserName,
}) => {
  test.skip(browserName === 'webkit', 'Safari skips links on Tab')
  await serve(page, { sections: 2, links: 2 })
  await open(page, { width: 375, height: 800 })
  const toggle = page.getByRole('checkbox', { name: 'Sections: Section 2' })
  await toggle.focus()
  await page.keyboard.press('Space')
  const order = []
  for (let i = 0; i < 7; i++) {
    order.push(
      await page.evaluate(() => {
        const el = document.activeElement as HTMLElement
        return el.matches('.mc-nav-toggle') ? 'toggle' : el.textContent
      }),
    )
    await page.keyboard.press('Tab')
  }
  expect(order).toEqual([
    'toggle',
    'Section 1',
    'Section 2',
    'Theme',
    'Directory page 1',
    'Directory page 2',
    'Content link',
  ])
})

test(
  'it has no accessibility violations wide in light and dark, and narrow with the panel open',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await open(page)
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      expect(
        (await new AxeBuilder({ page }).analyze()).violations,
        colorScheme,
      ).toEqual([])
    }
    await page.setViewportSize({ width: 375, height: 800 })
    await page.locator('.mc-nav-menu').click()
    await landed(page)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  },
)

test('moving the current link in the rail and the section links changes no element width', async ({
  page,
}) => {
  await open(page)
  const moveTo = (index: number) =>
    page.evaluate((index) => {
      for (const list of ['.mc-rail-links', '.mc-section-links'])
        document.querySelectorAll(`${list} a`).forEach((a, i) => {
          if (i === index) a.setAttribute('aria-current', 'page')
          else a.removeAttribute('aria-current')
        })
    }, index)
  await withRealBold(page)
  await moveTo(0)
  const everything = page.locator(
    '.mc-rail, .mc-rail-links a, .mc-section-links, .mc-section-links a, .mc-section-links .mc-steady',
  )
  await expectSteadyWidth(everything, () => moveTo(2))
  await expectSteadyWidth(everything, () => moveTo(0))
  await moveTo(2)
  await expect(page.locator('.mc-section-links .mc-steady').nth(2)).toHaveCSS(
    'font-weight',
    '700',
  )
  await expect(page.locator('.mc-section-links .mc-steady').nth(0)).toHaveCSS(
    'font-weight',
    '500',
  )
  // A row shows its current link by a bar and a fill, not by weight.
  await expect(page.locator('.mc-rail-links a').nth(2)).toHaveCSS(
    'font-weight',
    '500',
  )
})

test('the current link in the rail and in the section links says so in words', async ({
  page,
}) => {
  await open(page)
  const rail = page.locator('.mc-rail-links a')
  const links = page.locator('.mc-section-links a')
  await expectSaidInWords(rail.nth(1), ['Section 2', 'current page'])
  await expectSaidInWords(links.nth(1), ['Directory page 2', 'current page'])
  await expect(expectSaidInWords(rail.nth(0), 'current')).rejects.toThrow(
    /said in words/,
  )
  await expect(expectSaidInWords(links.nth(0), 'current')).rejects.toThrow(
    /said in words/,
  )
})
