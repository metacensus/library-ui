import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Nav } from '@metacensus/library-ui'
import { expectSteadyWidth } from './rules/steady.js'
import { expectSaidInWords } from './rules/words'
const harnessPort = Number(process.env.HARNESS_PORT ?? 5919)
const sitePort = harnessPort + 1

// The site renders Nav through Header.astro.
test.use({ baseURL: `http://localhost:${sitePort}` })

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
test('at 375 px with the Menu open, the header has no accessibility violations in light and dark', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    await page.goto('/')
    await page.locator('.mc-nav-menu').click()
    await expect(header(page).locator('.mc-nav-links')).toBeVisible()
    expect(
      (await new AxeBuilder({ page }).analyze()).violations,
      colorScheme,
    ).toEqual([])
  }
})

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

test('under 48rem a current link in the open Menu is not bold', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/')
  await page.evaluate(() =>
    document
      .querySelector('.mc-nav-links a')!
      .setAttribute('aria-current', 'page'),
  )
  await expect(
    header(page).locator('.mc-nav-links .mc-steady').first(),
  ).toHaveCSS('font-weight', '500')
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
  test.use({ baseURL: `http://localhost:${harnessPort}` })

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
    let loads = 0
    page.on('load', () => loads++)
    const nav = page.getByRole('navigation', { name: 'Main' })
    const links = page.locator('.mc-nav-links')
    const open = () => nav.getByText('Menu', { exact: true }).click()
    await open()
    await expect(links).toBeVisible()
    for (const modifier of ['ControlOrMeta', 'Shift'] as const) {
      await nav
        .getByRole('link', { name: 'Why' })
        .click({ modifiers: [modifier] })
      await expect(links).toBeVisible()
    }
    await nav.getByRole('link', { name: 'Why' }).click()
    await expect(links).toBeHidden()
    await open()
    await nav.getByRole('link', { name: 'Research' }).focus()
    await page.keyboard.press('Enter')
    await expect(links).toBeHidden()
    expect(await page.evaluate(() => window.calls)).toEqual([
      ['Why'],
      ['Why'],
      ['Why'],
      ['Research'],
    ])
    expect(loads).toBe(0)
  })
})
