import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { runsAxe } from './review-desk'
import { landed, whole } from './rules/motion'

/** Mounts a Menu given `at`, and the app that opens it: a 400px-wide box at
 *  the page's top left, between two links, holding two cards, a 400px-wide
 *  card, an SVG card and a note the app opens no menu over. A right-click in
 *  the box, but on the note, opens the menu where it lands; Shift+F10 or the
 *  context-menu key on a focused card opens it at the card's middle, and the
 *  browser's own `contextmenu` after it is ignored. Calls are logged to
 *  `window.calls`. */
const mount = (page: Page) =>
  page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const calls: unknown[][] = (window.calls = [])
    let at: { x: number; y: number } | null = null
    const box = () => document.querySelector('[data-area]')!
    const render = () =>
      mount(
        h(
          'main',
          null,
          h('h1', null, 'Context menu'),
          h('a', { href: '#' }, 'Before'),
          h(
            'div',
            {
              'data-area': '',
              style: {
                position: 'fixed',
                top: '120px',
                left: '40px',
                width: '400px',
                height: '300px',
              },
            },
            h('button', { type: 'button' }, 'Alpha'),
            h('button', { type: 'button' }, 'Beta'),
            h('button', { type: 'button', style: { width: '400px' } }, 'Wide'),
            h(
              'svg',
              { width: 120, height: 48, style: { display: 'block' } },
              h(
                'g',
                { tabIndex: 0, role: 'button', 'aria-label': 'Gamma' },
                h('rect', { width: 120, height: 48, fill: 'currentColor' }),
              ),
            ),
            h('p', { 'data-decline': '' }, 'No menu here'),
          ),
          h(ui.Menu, {
            label: 'Cards',
            at,
            onClose: () => {
              calls.push(['close'])
              at = null
              void render()
            },
            items: [
              { id: 'rename', label: 'Rename' },
              { id: 'duplicate', label: 'Duplicate' },
              { id: 'archive', label: 'Archive', disabled: true },
            ],
            onAction: (id: string) => calls.push(['action', id]),
          }),
          h('a', { href: '#' }, 'After'),
        ),
      )
    const ask = (x: number, y: number) => {
      at = { x, y }
      void render()
    }
    window.addEventListener('contextmenu', (e) => {
      const target = e.target as Element
      if (!box().contains(target) || target.closest('[data-decline]')) return
      e.preventDefault()
      if (!at) ask(e.clientX, e.clientY)
    })
    window.addEventListener('keydown', (e) => {
      const target = e.target as Element
      if (e.key !== 'ContextMenu' && !(e.shiftKey && e.key === 'F10')) return
      if (!box().contains(target) || target === box()) return
      e.preventDefault()
      const r = target.getBoundingClientRect()
      ask(r.x + r.width / 2, r.y + r.height / 2)
    })
    return render()
  })

const menu = (page: Page) => page.getByRole('menu')
const panel = (page: Page) => page.locator('.mc-popover')
const item = (page: Page, name: string) => page.getByRole('menuitem', { name })
const card = (page: Page, name: string) => page.getByRole('button', { name })
const calls = (page: Page) => page.evaluate(() => window.calls)

/** The open panel's box, once it has grown in whole. */
const opened = async (page: Page) => {
  await expect(menu(page)).toBeVisible()
  await landed(page)
  await whole(panel(page))
  return (await panel(page).boundingBox())!
}

/** Expects `at` within a pixel of `x`, and of 6px below `y`, the gap every
 *  panel keeps. */
const near = (at: { x: number; y: number }, x: number, y: number) => {
  expect(Math.abs(at.x - x)).toBeLessThanOrEqual(1)
  expect(Math.abs(at.y - (y + 6))).toBeLessThanOrEqual(1)
}

/** Opens the menu from `name`'s card by `key`, at the card's middle. */
const byKey = async (page: Page, name: string, key = 'Shift+F10') => {
  await card(page, name).focus()
  await page.keyboard.press(key)
  await expect(item(page, 'Rename')).toBeFocused()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('given a point, the menu opens there with no trigger, named by `label`, on its first item', async ({
  page,
}) => {
  await mount(page)
  await expect(menu(page)).toHaveCount(0)
  await page.mouse.click(240, 380, { button: 'right' })
  near(await opened(page), 240, 380)
  await expect(menu(page)).toHaveAccessibleName('Cards')
  await expect(item(page, 'Rename')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(item(page, 'Duplicate')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(menu(page)).toBeHidden()
  expect(await calls(page)).toEqual([['action', 'duplicate'], ['close']])
})

test('where the app declines, nothing opens', async ({ page }) => {
  await mount(page)
  await page.getByText('No menu here').click({ button: 'right' })
  await page.waitForTimeout(300)
  await expect(menu(page)).toHaveCount(0)
  expect(await calls(page)).toEqual([])
})

for (const key of ['Shift+F10', 'ContextMenu'])
  test(`${key} on a card opens it at the card's middle on its first item; arrows wrap past a disabled item, and Escape returns focus to the card`, async ({
    page,
  }) => {
    await mount(page)
    await byKey(page, 'Beta', key)
    const beta = (await card(page, 'Beta').boundingBox())!
    near(await opened(page), beta.x + beta.width / 2, beta.y + beta.height / 2)
    for (const [press, name] of [
      ['ArrowDown', 'Duplicate'],
      ['ArrowDown', 'Rename'],
      ['ArrowUp', 'Duplicate'],
    ] as const) {
      await page.keyboard.press(press)
      await expect(item(page, name), press).toBeFocused()
    }
    await page.keyboard.press('Escape')
    await expect(menu(page)).toBeHidden()
    await expect(card(page, 'Beta')).toBeFocused()
    expect(await calls(page)).toEqual([['close']])
  })

test('opened over an SVG card, Escape returns focus to it', async ({
  page,
}) => {
  await mount(page)
  await byKey(page, 'Gamma')
  await page.keyboard.press('Escape')
  await expect(menu(page)).toBeHidden()
  await expect(card(page, 'Gamma')).toBeFocused()
})

test('Enter or a click runs the action once and closes the menu, Enter returning focus to the card that held it', async ({
  page,
}) => {
  await mount(page)
  await byKey(page, 'Alpha')
  await page.keyboard.press('Enter')
  await expect(menu(page)).toBeHidden()
  await expect(card(page, 'Alpha')).toBeFocused()
  // WebKit's press on a button leaves focus on the page, not the button, so
  // what held focus differs by engine.
  await card(page, 'Alpha').click({ button: 'right' })
  await item(page, 'Duplicate').click()
  await expect(menu(page)).toBeHidden()
  expect(await calls(page)).toEqual([
    ['action', 'rename'],
    ['close'],
    ['action', 'duplicate'],
    ['close'],
  ])
})

test('a press or a right-click outside closes it, a press returning focus', async ({
  page,
}) => {
  await mount(page)
  await byKey(page, 'Alpha')
  // React Aria lays an underlay over the page, so the press lands on it.
  await page.mouse.click(700, 500)
  await expect(menu(page)).toBeHidden()
  await expect(card(page, 'Alpha')).toBeFocused()
  await byKey(page, 'Alpha')
  await page.mouse.click(700, 500, { button: 'right' })
  await expect(menu(page)).toBeHidden()
  expect(await calls(page)).toEqual([['close'], ['close']])
})

test('its panel is 320px wide opened from a 400px-wide card', async ({
  page,
}) => {
  await mount(page)
  await byKey(page, 'Wide')
  const { width } = await opened(page)
  expect(Math.abs(width - 320)).toBeLessThanOrEqual(0.5)
})

/** Sets each scheme on the page and runs `check` in it. */
const schemes = async (
  page: Page,
  check: (scheme: string) => Promise<void>,
) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.evaluate(() => {
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
    })
    await check(scheme)
  }
}

test('axe passes closed and open, in light and dark', async ({ page }) => {
  await mount(page)
  await schemes(page, async (scheme) => {
    await page.keyboard.press('Escape')
    await expect(menu(page)).toHaveCount(0)
    await card(page, 'Alpha').focus()
    if (runsAxe(page))
      expect(
        (await new AxeBuilder({ page }).analyze()).violations,
        scheme,
      ).toEqual([])
    await byKey(page, 'Alpha')
    await landed(page)
    // The open panel hides the page, and its main with it.
    if (runsAxe(page))
      expect(
        (
          await new AxeBuilder({ page })
            .disableRules(['region', 'landmark-one-main'])
            .analyze()
        ).violations,
        scheme,
      ).toEqual([])
  })
})
