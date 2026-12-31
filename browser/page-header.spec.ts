import AxeBuilder from '@axe-core/playwright'
import { expect, fresh, test, type Page } from './shared'
import { createElement as h } from 'react'
import { PageHeader } from '@metacensus/library-ui'
import { baselines } from './rules/baseline'
import {
  expectFadeOnly,
  expectInstant,
  landed,
  slow,
  stops,
} from './rules/motion'

// @ts-expect-error: the action row replaced `actions`.
h(PageHeader, { title: 'A page', actions: null })

type Opts = {
  width?: string
  wide?: boolean
  crumbs?: number
  sticky?: boolean
}

const mount = async (page: Page, opts: Opts = {}) => {
  await fresh(page)
  await page.evaluate(({ width, wide, crumbs = 2, sticky }) => {
    const { ui, h, mount } = window.harness
    const trail = [
      { href: '#studies', label: 'Studies' },
      { href: '#task-list', label: 'Tasks' },
      { href: '#genotype', label: 'Genotypes' },
      { href: '#group', label: 'Groups' },
    ].slice(0, crumbs)
    const header = h(ui.PageHeader, {
      title: 'Severe toxicity by genotype',
      breadcrumb: trail,
      status: h(ui.Chip, { family: 'blue' }, 'In review'),
      description:
        'Check each genotype group against the paper before you approve.',
      sticky,
      destructiveAction: h(
        ui.Button,
        { variant: 'secondary', danger: true, href: '#withdraw' },
        'Withdraw',
      ),
      secondaryActions: wide
        ? h(ui.Button, { variant: 'secondary', href: '#share' }, 'Share')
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
          ],
      actionStatus: wide
        ? h(ui.StatusLine, { state: 'done', children: 'Saved 2 minutes ago.' })
        : undefined,
      action: h(ui.Button, { href: '#approve' }, 'Approve'),
    })
    return mount(
      h(
        'main',
        null,
        width ? h('div', { style: { width } }, header) : header,
        h('a', { href: '#after' }, 'After'),
        sticky ? h('div', { style: { height: '300vh' } }) : null,
      ),
    )
  }, opts)
  await expect(page.locator('.mc-page-header')).toBeVisible()
}

const box = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect)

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

test('the crumbs are captions split by chevrons, which say nothing', async ({
  page,
}) => {
  await mount(page)
  const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' })
  await expect(crumbs.locator('svg')).toHaveCount(1)
  await expect(crumbs.locator('svg')).toHaveAttribute('aria-hidden', 'true')
  await expect(crumbs).not.toContainText('/')
  await expect(crumbs.locator('ol')).toHaveClass(/mc-type-caption/)
})

test('Tab moves through the crumbs, then the action row from its start to the primary', async ({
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
    'Withdraw',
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

test('at 1280 px the action row sits on the title’s baseline at the row’s end, the primary last, and the description under both', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mount(page)
  const [title, status, approve] = await baselines(page, [
    '.mc-page-header h1',
    '.mc-page-header .mc-chip',
    '.mc-page-header-actions > a:last-child',
  ])
  expect(Math.abs(title! - status!)).toBeLessThan(1)
  expect(Math.abs(title! - approve!)).toBeLessThan(1)
  const header = await box(page, '.mc-page-header')
  const primary = await box(page, '.mc-page-header-actions > a:last-child')
  expect(header.right - primary.right).toBeLessThan(1)
  const description = await box(page, '.mc-page-header-description')
  expect(description.top).toBeGreaterThanOrEqual(
    (await box(page, '.mc-page-header-actions')).bottom,
  )
})

test('the title is the display role and the description is held to 60ch', async ({
  page,
}) => {
  await mount(page)
  await expect(page.locator('.mc-page-header h1')).toHaveClass(
    /mc-type-display/,
  )
  const [measure, ch] = await page
    .locator('.mc-page-header-description')
    .evaluate((el) => {
      const probe = document.createElement('span')
      probe.textContent = '0'
      el.append(probe)
      const width = probe.getBoundingClientRect().width
      probe.remove()
      return [parseFloat(getComputedStyle(el).maxWidth), width]
    })
  expect(Math.abs(measure! - 60 * ch!)).toBeLessThan(1)
})

test('the destructive action stands apart from the safe ones', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mount(page)
  const danger = await box(page, 'a[href="#withdraw"]')
  const share = await box(page, 'a[href="#share"]')
  const more = await box(page, '.mc-page-header-actions button')
  expect(share.left - danger.right).toBeGreaterThan(
    (more.left - share.right) * 2,
  )
})

test('in a 30rem wrapper the action row wraps under the title', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mount(page, { width: '30rem' })
  expect(
    (await box(page, '.mc-page-header-actions')).top,
  ).toBeGreaterThanOrEqual((await box(page, '.mc-page-header h1')).bottom)
})

test('under 36rem of its own width more than two ancestors fold behind a button that shows them', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mount(page, { width: '30rem', crumbs: 4 })
  const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' })
  await expect(crumbs.getByRole('link')).toHaveText(['Studies', 'Groups'])
  const more = crumbs.getByRole('button', { name: 'Show 2 more' })
  await more.click()
  await expect(crumbs.getByRole('link')).toHaveText([
    'Studies',
    'Tasks',
    'Genotypes',
    'Groups',
  ])
  await expect(crumbs.getByRole('link', { name: 'Tasks' })).toBeFocused()
})

test('from 36rem every ancestor shows', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mount(page, { crumbs: 4 })
  const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' })
  await expect(crumbs.getByRole('link')).toHaveCount(4)
  await expect(crumbs.getByRole('button')).toHaveCount(0)
})

test('at 375 px the action row wraps under the title and the page does not scroll sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await mount(page)
  expect(
    (await box(page, '.mc-page-header-actions')).top,
  ).toBeGreaterThanOrEqual((await box(page, '.mc-page-header h1')).bottom)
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

test('in a 40rem wrapper, a row too wide to sit beside the title wraps under it and nothing overflows', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mount(page, { width: '40rem', wide: true })
  expect(
    (await box(page, '.mc-page-header-actions')).top,
  ).toBeGreaterThanOrEqual((await box(page, '.mc-page-header-title')).bottom)
  const { header, page: sideways } = await overflow(page)
  expect(header).toBeLessThanOrEqual(0)
  expect(sideways).toBeLessThanOrEqual(0)
})

test.describe('sticky', () => {
  const copy = (page: Page) => page.locator('.mc-page-header-condensed')

  test('once the heading scrolls away, a compact copy of the title, status and action sticks to the top, hidden and out of the tab order', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await mount(page, { sticky: true })
    await expect(copy(page)).toHaveCount(0)
    await page.evaluate(() => scrollTo(0, 600))
    await expect(copy(page)).toBeVisible()
    await expect(copy(page)).toHaveAttribute('aria-hidden', 'true')
    await expect(copy(page)).toContainText('Severe toxicity by genotype')
    await expect(copy(page)).toContainText('In review')
    await expect(copy(page).locator('a')).toHaveAttribute('tabindex', '-1')
    await expect(copy(page).locator('h1, h2')).toHaveCount(0)
    await landed(page)
    expect((await box(page, '.mc-page-header-condensed')).top).toBe(0)
    await expect(page.getByRole('heading')).toHaveCount(1)
    await page.evaluate(() => scrollTo(0, 0))
    await expect(copy(page)).toHaveCount(0)
  })

  test('the copy only fades under reduced motion, and lands at once after a key', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await mount(page, { sticky: true })
    await page.evaluate(() => new Function(window.harness.ui.displayScript)())
    await stops(page, async () => {
      await page.evaluate(() => scrollTo(0, 0))
      await expect(copy(page)).toHaveCount(0)
      const undo = await slow(page, ':root')
      await page.evaluate(() => scrollTo(0, 600))
      await expect(copy(page)).toBeAttached()
      await expectFadeOnly(copy(page))
      await undo()
    })
    await page.evaluate(() => scrollTo(0, 0))
    await expect(copy(page)).toHaveCount(0)
    await page.keyboard.press('End')
    await expect(copy(page)).toBeVisible()
    await expectInstant(copy(page))
  })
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
