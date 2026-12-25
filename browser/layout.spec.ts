import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { site } from './origins'
import { landed } from './rules/motion'
test.use({ baseURL: site })

test('the main bar has the brand at the left, links centred, actions at the right', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  const box = async (locator: ReturnType<typeof page.locator>) =>
    (await locator.boundingBox())!
  const header = page.locator('header.mc-header')
  const home = await box(header.locator('a.mc-header-home'))
  const nav = await box(header.getByRole('navigation', { name: 'Primary' }))
  const join = await box(header.getByRole('link', { name: 'Join us' }))
  const links = header.getByRole('navigation', { name: 'Primary' })
  await expect(links.getByRole('link')).toHaveText(['Why', 'Research', 'Blog'])
  expect(home.x).toBeLessThan(nav.x)
  expect(nav.x + nav.width).toBeLessThan(join.x)
  expect(join.x + join.width).toBeGreaterThan(1200)
})

test("the head holds the organization's JSON-LD", async ({ page }) => {
  await page.goto('/')
  const script = page.locator('head script[type="application/ld+json"]')
  expect(JSON.parse((await script.textContent())!)).toMatchObject({
    '@type': 'Organization',
    name: 'MetaCensus',
  })
})

test('the main bar scrolls away and the section bar sticks at the top', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await page.evaluate(() => window.scrollTo(0, 1000))
  const header = await page.locator('header.mc-header').boundingBox()
  expect(header!.y + header!.height).toBeLessThan(0)
  const bar = await page.locator('.mc-section-bar').boundingBox()
  expect(bar!.y).toBe(0)
})

test('at 375 px the main bar is one row under 64 px, the brand a mark and the links in the Menu', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/')
  const header = page.locator('header.mc-header')
  expect((await header.boundingBox())!.height).toBeLessThan(64)
  const home = (await header.locator('a.mc-header-home').boundingBox())!
  expect(home.width).toBeLessThan(40)
  await expect(header.locator('a.mc-header-home')).toHaveCSS(
    'overflow',
    'hidden',
  )
  const items = [
    header.locator('a.mc-header-home'),
    header.locator('.mc-nav-menu'),
    header.getByRole('link', { name: 'Join us' }),
  ]
  const boxes = await Promise.all(items.map((i) => i.boundingBox()))
  const tops = boxes.map((b) => b!.y + b!.height / 2)
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(4)
  const last = boxes.at(-1)!
  expect(last.x + last.width).toBeLessThanOrEqual(375)
  const links = header.locator('.mc-nav-links')
  await expect(links).toBeHidden()
  await header.locator('.mc-nav-menu').click()
  await expect(links.getByRole('link')).toHaveText(['Why', 'Research', 'Blog'])
  await expect(links).toBeVisible()
})

test('the footer links the legal section once and the organization on GitHub', async ({
  page,
}) => {
  await page.goto('/')
  const footer = page.locator('footer.mc-footer')
  await expect(footer.locator('a[href="/legal/"]')).toHaveCount(1)
  await expect(footer.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/metacensus',
  )
  await expect(footer).toContainText('© 2023–2026 MetaCensus.')
})

test('the footer lays its labelled columns in equal tracks that fit at 375 px', async ({
  page,
}) => {
  await page.goto('/')
  const columns = page.locator('footer.mc-footer nav.mc-footer-column')
  await expect(columns.getByRole('heading')).toHaveText([
    'Get involved',
    'About',
  ])
  const widths = (await columns.evaluateAll((els) =>
    els.map((el) => el.getBoundingClientRect().width),
  )) as number[]
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1)
  await page.setViewportSize({ width: 375, height: 800 })
  const scroll = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(scroll.width).toBeLessThanOrEqual(scroll.client)
})

test.describe('with JS disabled', () => {
  test.use({ javaScriptEnabled: false })

  test('at 375 px the Menu opens the links', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto('/')
    const links = page.locator('header.mc-header .mc-nav-links')
    await expect(links).toBeHidden()
    await page.locator('.mc-nav-menu').click()
    await expect(links).toBeVisible()
  })
})

test('the header and footer render in no island', async ({ page }) => {
  await page.goto('/')
  await expect(
    page.locator('astro-island header, astro-island footer'),
  ).toHaveCount(0)
})

test('the licence line reads with its space inside the footer, clear of the display button at 375 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/')
  const line = page.getByRole('contentinfo').locator('.mc-footer-tagline')
  await expect(line).toContainText(
    'Text licensed CC BY 4.0, except steward photos and the MetaCensus logo.',
  )
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  const a = (await line.boundingBox())!
  const b = (await page.locator('.mc-display button').first().boundingBox())!
  const apart =
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y
  expect(apart).toBe(true)
})

test(
  'the layout has no accessibility violations, light or dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      await page.goto('/')
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations).toEqual([])
    }
  },
)

test(
  'the layout has no accessibility violations at 375 px with the Menu open',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto('/')
    await page.locator('.mc-nav-menu').click()
    await expect(page.locator('.mc-nav-links')).toBeVisible()
    // Contrast is read once the fold has grown in, not mid-fade.
    await landed(page)
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations).toEqual([])
  },
)

test('the section bar marks the section in view and slides its marker there; a click jumps with no smooth scroll', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  const bar = page.getByRole('navigation', { name: 'Sections' })
  await expect(bar.locator('[aria-current]')).toHaveCount(0)
  await page.evaluate(() =>
    document.getElementById('cost')!.scrollIntoView({ block: 'start' }),
  )
  const cost = bar.getByRole('link', { name: 'The cost' })
  await expect(cost).toHaveAttribute('aria-current', 'location')
  await expect(bar.locator('[aria-current]')).toHaveCount(1)
  await expect(cost.locator('.mc-steady')).toHaveCSS('font-weight', '700')
  const placed = () =>
    page.evaluate(() => {
      const mark = document.querySelector('.mc-section-bar .mc-tab-indicator')!
      const link = document.querySelector('.mc-section-bar [aria-current]')!
      const a = mark.getBoundingClientRect()
      const b = link.getBoundingClientRect()
      // The marker sits on whole pixels, so within one of the link's box.
      return [a.left - b.left, a.width - b.width].map((d) => Math.abs(d) < 1.5)
    })
  await expect.poll(placed).toEqual([true, true])
  await bar.getByRole('link', { name: 'The people' }).click()
  await expect(bar.getByRole('link', { name: 'The people' })).toHaveAttribute(
    'aria-current',
    'location',
  )
  expect(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).scrollBehavior,
    ),
  ).toBe('auto')
})

test.describe('with scripts blocked', () => {
  test.use({ javaScriptEnabled: false })

  test('the section bar renders its links, marking none', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto('/')
    const bar = page.getByRole('navigation', { name: 'Sections' })
    await expect(bar.getByRole('link')).toHaveCount(4)
    await expect(bar.locator('[aria-current]')).toHaveCount(0)
    await expect(bar.locator('.mc-tab-indicator')).toBeHidden()
    expect(errors).toEqual([])
  })
})
