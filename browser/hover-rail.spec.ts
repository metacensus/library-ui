import AxeBuilder from '@axe-core/playwright'
import { expect, fresh, test, type Page } from './shared'
import {
  expectFadeOnly,
  expectInstant,
  landed,
  slow,
  stops,
} from './rules/motion.js'

/** A HoverRail in a SectionShell, its sections iconed, the second current,
 *  a settings section at its end, a footer button, and a link in the page. */
const mount = (page: Page) =>
  page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const section = (label: string, extra = {}) => ({
      href: `#${label.toLowerCase()}`,
      label,
      icon: h(ui.CheckIcon),
      ...extra,
    })
    return mount(
      h(
        ui.SectionShell,
        {
          rail: h(ui.HoverRail, {
            sections: [
              section('Topics'),
              section('Votes', { current: true }),
              section('Reviews', { count: 3, countLabel: '3 reviews waiting' }),
            ],
            footerSections: [section('Settings')],
            footer: h(ui.Button, { variant: 'secondary' }, 'Search'),
          }),
        },
        h('h1', null, 'Votes'),
        h('a', { href: '#end' }, 'Content link'),
      ),
    )
  })

const panel = (page: Page) => page.locator('.mc-rail-panel')
const width = async (page: Page) => (await panel(page).boundingBox())!.width
const mainX = async (page: Page) =>
  (await page.locator('main').boundingBox())!.x
const label = (page: Page) => page.locator('.mc-rail-label').first()

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await fresh(page)
  await mount(page)
  await page.mouse.move(1200, 700)
})

test('at rest it shows only its icons, and the pointer over it opens it over the page, which does not move, until the pointer leaves', async ({
  page,
}) => {
  const rest = await mainX(page)
  expect(await width(page)).toBeCloseTo(56, 0)
  await expect(label(page)).toHaveCSS('opacity', '0')
  await page.locator('.mc-rail-icon').first().hover()
  await expect.poll(() => width(page)).toBeCloseTo(240, 0)
  await expect(label(page)).toHaveCSS('opacity', '1')
  await expect(page.getByRole('button', { name: 'Search' })).toBeVisible()
  expect(await mainX(page)).toBe(rest)
  await page.mouse.move(1200, 700)
  await expect.poll(() => width(page)).toBeCloseTo(56, 0)
  await expect(label(page)).toHaveCSS('opacity', '0')
})

test('keyboard focus inside opens it, and focus leaving closes it', async ({
  page,
}) => {
  // WebKit leaves links out of Tab's order; focus after a key is keyboard focus.
  await page.keyboard.press('Shift')
  await page.getByRole('link', { name: 'Topics' }).focus()
  await expect(page.locator('.mc-rail :focus-visible')).toHaveCount(1)
  await expect.poll(() => width(page)).toBeCloseTo(240, 0)
  await page.getByRole('link', { name: 'Content link' }).focus()
  await expect.poll(() => width(page)).toBeCloseTo(56, 0)
})

test('a click on a link leaves it to close once the pointer leaves', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Topics' }).click()
  await page.mouse.move(1200, 700)
  await expect.poll(() => width(page)).toBeCloseTo(56, 0)
})

test('it is a labelled nav whose links are named by their labels at rest and open, the current one marked', async ({
  page,
}) => {
  const nav = page.getByRole('navigation', { name: 'Sections' })
  const names = [
    'Topics',
    'Votes',
    /^Reviews\s*,\s*3 reviews waiting$/,
    'Settings',
  ]
  for (const name of names)
    await expect(nav.getByRole('link', { name })).toHaveCount(1)
  await expect(nav.getByRole('link', { name: 'Votes' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(nav.getByRole('img')).toHaveCount(0)
})

test('under reduced motion its edge lands at once and only its labels fade, and after a key it lands at once', async ({
  page,
}) => {
  await stops(page, async (stop) => {
    const undo = await slow(page, '.mc-rail')
    await page.locator('.mc-rail-icon').first().hover()
    expect(await width(page), stop).toBeCloseTo(240, 0)
    await expectFadeOnly(page.locator('.mc-rail'))
    await undo()
    await page.mouse.move(1200, 700)
    await expect.poll(() => width(page)).toBeCloseTo(56, 0)
  })
  await landed(page)
  // As displayScript marks it on a key press, which the harness's page lacks.
  await page.evaluate(() => (document.documentElement.dataset.mcInput = 'key'))
  await page.getByRole('link', { name: 'Topics' }).focus()
  await expectInstant(page.locator('.mc-rail'))
  expect(await width(page)).toBeCloseTo(240, 0)
})

test('at 375px it folds under a toggle naming the current section, as a Rail does', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  const nav = page.getByRole('navigation', { name: 'Sections' })
  await expect(
    nav.getByRole('checkbox', { name: 'Sections: Votes' }),
  ).toBeAttached()
  await expect(page.locator('.mc-rail-links').first()).toBeHidden()
  await nav.locator('.mc-nav-menu').click()
  await expect(label(page)).toBeVisible()
  await expect(label(page)).toHaveCSS('opacity', '1')
})

test(
  'axe passes at rest and open, in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      for (const open of [false, true]) {
        if (open) await page.locator('.mc-rail-icon').first().hover()
        else await page.mouse.move(1200, 700)
        await expect.poll(() => width(page)).toBeCloseTo(open ? 240 : 56, 0)
        expect(
          (await new AxeBuilder({ page }).analyze()).violations,
          `${scheme}, ${open ? 'open' : 'at rest'}`,
        ).toEqual([])
      }
    }
  },
)
