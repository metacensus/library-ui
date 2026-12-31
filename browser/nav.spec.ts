import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { harness, site } from './origins'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Nav } from '@metacensus/library-ui'
import {
  expectFoldCloses,
  expectFoldStaysClosedNarrowing,
} from './rules/fold.js'
import {
  expectFadeOnly,
  expectInstant,
  landed,
  slow,
  stops,
} from './rules/motion'
import { expectSteadyWidth, withRealBold } from './rules/steady.js'
import { expectSaidInWords } from './rules/words'

// The site renders Nav through Header.astro.
test.use({ baseURL: site })

const header = (page: Page) => page.locator('header.mc-header')
const link = (page: Page, name: string) =>
  header(page).getByRole('link', { name, exact: true })

test.describe('with JS disabled', () => {
  test.use({ javaScriptEnabled: false })

  test('at 375 px Tab reaches the Menu, Space opens it, and Tab runs its links', async ({
    page,
    browserName,
  }) => {
    // WebKit tabs to checkboxes and links only with Alt.
    const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
    const back = browserName === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab'
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto('/')
    const links = header(page).locator('.mc-nav-links')
    await page.keyboard.press(tab)
    await expect(header(page).locator('a.mc-header-home')).toBeFocused()
    await page.keyboard.press(tab)
    await expect(page.locator('.mc-nav-toggle')).toBeFocused()
    const menu = page.locator('.mc-nav-menu')
    await expect(menu).toHaveCSS('outline-style', 'solid')
    await expect(menu).toHaveCSS('outline-width', '2px')

    await page.keyboard.press(' ')
    await expect(links).toBeVisible()
    for (const name of ['Why', 'Research', 'Blog', 'Join us']) {
      await page.keyboard.press(tab)
      await expect(link(page, name)).toBeFocused()
    }
    for (let i = 0; i < 4; i++) await page.keyboard.press(back)
    await expect(page.locator('.mc-nav-toggle')).toBeFocused()
    await page.keyboard.press(' ')
    await expect(links).toBeHidden()
  })

  test('at 375 px Enter on a link in the open Menu follows it', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto('/')
    await page.locator('.mc-nav-menu').click()
    await link(page, 'Blog').focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/blog\/$/)
  })

  test('at 1280 px the Menu takes no Tab stop', async ({
    page,
    browserName,
  }) => {
    const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/')
    await page.keyboard.press(tab)
    await expect(header(page).locator('a.mc-header-home')).toBeFocused()
    await page.keyboard.press(tab)
    await expect(link(page, 'Why')).toBeFocused()
  })
})

// axe needs JS.
test(
  'at 375 px with the Menu open, the header has no accessibility violations in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      await page.goto('/')
      await page.locator('.mc-nav-menu').click()
      await expect(header(page).locator('.mc-nav-links')).toBeVisible()
      await landed(page)
      expect(
        (await new AxeBuilder({ page }).analyze()).violations,
        colorScheme,
      ).toEqual([])
    }
  },
)

test('moving the current link changes no element width', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  const moveTo = (index: number) =>
    page.evaluate((index) => {
      document.querySelectorAll('.mc-nav-links a').forEach((a, i) => {
        if (i === index) a.setAttribute('aria-current', 'page')
        else a.removeAttribute('aria-current')
      })
    }, index)
  await withRealBold(page)
  await moveTo(0)
  const everything = header(page).locator(
    '.mc-nav-links, .mc-nav-links li, .mc-nav-links a, .mc-nav-links .mc-steady',
  )
  await expectSteadyWidth(everything, () => moveTo(2))
  await expectSteadyWidth(everything, () => moveTo(1))
  const labels = header(page).locator('.mc-nav-links .mc-steady')
  await expect(labels.nth(1)).toHaveCSS('font-weight', '700')
  await expect(labels.nth(0)).toHaveCSS('font-weight', '500')
  await expect(labels.nth(2)).toHaveCSS('font-weight', '500')
})

test('the current link is marked in shape as well as colour: a bar under it in the row, at its start in the open Menu, and bold in both', async ({
  page,
}) => {
  const mark = () =>
    page.evaluate(() =>
      document.querySelectorAll('.mc-nav-links a').forEach((a, i) => {
        if (i === 1) a.setAttribute('aria-current', 'page')
        else a.removeAttribute('aria-current')
      }),
    )
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await mark()
  const current = header(page).locator('.mc-nav-links a[aria-current="page"]')
  await expect(current).toHaveCSS('border-bottom-width', '2px')
  await expect(current).not.toHaveCSS('border-bottom-color', 'rgba(0, 0, 0, 0)')
  await expect(header(page).locator('.mc-nav-links a').first()).toHaveCSS(
    'border-bottom-color',
    'rgba(0, 0, 0, 0)',
  )
  await page.setViewportSize({ width: 375, height: 800 })
  await header(page).locator('.mc-nav-menu').click()
  await expect(current).toHaveCSS('box-shadow', /inset/)
  await expect(current.locator('.mc-steady')).toHaveCSS('font-weight', '700')
  // A row is measured once the fold has grown in, unscaled.
  await landed(page)
  const row = (await header(page)
    .locator('.mc-nav-links a')
    .first()
    .boundingBox())!
  expect(Math.round(row.height)).toBeGreaterThanOrEqual(44)
})

test('the current link Nav marks says it is the current page in words', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  const links = ['Why', 'Research', 'Blog'].map((label, i) => ({
    href: `/${label.toLowerCase()}/`,
    label,
    current: i === 2,
  }))
  await page.evaluate(
    (html) => {
      document.body.innerHTML = `<header class="mc-header">${html}</header>`
    },
    renderToStaticMarkup(createElement(Nav, { links })),
  )
  await expectSaidInWords(link(page, 'Blog'), ['Blog', 'current page'])
  await expect(
    expectSaidInWords(link(page, 'Research'), 'current'),
  ).rejects.toThrow(/said in words/)
})

test.describe('with a router, on the harness', () => {
  test.use({ baseURL: harness })

  test('below 48rem a followed link closes the open Menu, by click or Enter, and a modifier click leaves it open', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto('/')
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Nav'),
          h(ui.Nav, {
            links: ['Why', 'Research'].map((label) => ({
              href: `#${label.toLowerCase()}`,
              label,
              linkProps: {
                onClick: (event: { preventDefault(): void }) => {
                  event.preventDefault()
                  calls.push([label])
                },
              },
            })),
          }),
        ),
      )
    })
    await expectFoldCloses(
      page,
      page.getByRole('navigation', { name: 'Main' }),
      page.locator('.mc-nav-links'),
      ['Why', 'Research'],
      ['Why', 'Research'],
    )
  })
})

test.describe('hydrated, on the harness', () => {
  test.use({ baseURL: harness })

  const mountNav = async (page: Page) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto('/')
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      new Function(ui.displayScript)()
      return mount(
        h(
          'header',
          { className: 'mc-header' },
          h(ui.Nav, {
            links: ['Why', 'Research'].map((label) => ({
              href: `#${label.toLowerCase()}`,
              label,
            })),
          }),
        ),
      )
    })
  }

  test('narrowed across 48rem, the closed Menu draws no desktop row', async ({
    page,
  }) => {
    await mountNav(page)
    await expectFoldStaysClosedNarrowing(page, page.locator('.mc-nav-links'))
  })

  test('the toggle reads Close while open, and Escape closes the fold and returns focus to it', async ({
    page,
  }) => {
    await mountNav(page)
    const toggle = page.getByRole('checkbox', { name: 'Menu' })
    await page.locator('.mc-nav-menu').click()
    await expect(page.getByRole('checkbox', { name: 'Close' })).toBeChecked()
    await page.getByRole('link', { name: 'Why' }).focus()
    await page.keyboard.press('Escape')
    await expect(page.locator('.mc-nav-links')).toBeHidden()
    await expect(toggle).toBeFocused()
    await expect(toggle).not.toBeChecked()
  })

  test('after a followed link closes the fold, the toggle reads Menu', async ({
    page,
  }) => {
    await mountNav(page)
    await page.locator('.mc-nav-menu').click()
    await expect(page.getByRole('checkbox', { name: 'Close' })).toBeChecked()
    await page.getByRole('link', { name: 'Why' }).click()
    await expect(page.locator('.mc-nav-links')).toBeHidden()
    await expect(page.getByRole('checkbox', { name: 'Menu' })).not.toBeChecked()
  })

  test('the fold grows in from the toggle’s side, only fading under reduced motion, and lands at once after a key', async ({
    page,
  }) => {
    await mountNav(page)
    const fold = page.locator('.mc-nav-links')
    // Closed, the fold has no box, so the origin reads as declared.
    await expect(fold).toHaveCSS(
      'transform-origin',
      /^(100%|\d+(\.\d+)?px) 0px$/,
    )
    await stops(page, async () => {
      const undo = await slow(page, ':root')
      await page.locator('.mc-nav-menu').click()
      await expectFadeOnly(fold)
      await undo()
      await page.locator('.mc-nav-menu').click()
      await expect(fold).toBeHidden()
    })
    await page.getByRole('checkbox', { name: 'Menu' }).focus()
    await page.keyboard.press('Space')
    await expect(fold).toBeVisible()
    await expectInstant(fold)
  })
})
