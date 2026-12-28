import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { runsAxe } from './review-desk'
import { landed, whole } from './rules/motion'

/** Mounts a Menu given `context`: a 400 by 300 box at the page's top left,
 *  holding two cards, between two links. Its calls, and the box's own
 *  right-clicks, are logged to `window.calls`. */
const mount = (page: Page) =>
  page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const calls: unknown[][] = (window.calls = [])
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Context menu'),
        h('a', { href: '#' }, 'Before'),
        h(ui.Menu, {
          label: 'Cards',
          context: h(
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
              onContextMenu: () => calls.push(['own']),
            },
            h('button', { type: 'button' }, 'Alpha'),
            h('button', { type: 'button' }, 'Beta'),
          ),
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
  })

const area = (page: Page) => page.locator('[data-area]')
const menu = (page: Page) => page.getByRole('menu')
const panel = (page: Page) => page.locator('.mc-popover')
const item = (page: Page, name: string) => page.getByRole('menuitem', { name })
const card = (page: Page, name: string) => page.getByRole('button', { name })
const calls = (page: Page) => page.evaluate(() => window.calls)

/** The open panel's top left, once it has grown in whole. */
const corner = async (page: Page) => {
  await expect(menu(page)).toBeVisible()
  await landed(page)
  await whole(panel(page))
  const { x, y } = (await panel(page).boundingBox())!
  return { x, y }
}

/** Expects `at` within a pixel of `x`, and of 6px below `y`, the gap every
 *  panel keeps. */
const near = (at: { x: number; y: number }, x: number, y: number) => {
  expect(Math.abs(at.x - x)).toBeLessThanOrEqual(1)
  expect(Math.abs(at.y - (y + 6))).toBeLessThanOrEqual(1)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('a right-click in the element opens the menu where it lands, named by `label`, and its own handler still runs', async ({
  page,
}) => {
  await mount(page)
  await expect(area(page)).not.toHaveAttribute('aria-haspopup')
  await expect(menu(page)).toHaveCount(0)
  await page.mouse.click(240, 300, { button: 'right' })
  near(await corner(page), 240, 300)
  await expect(menu(page)).toHaveAccessibleName('Cards')
  await page.keyboard.press('ArrowDown')
  await expect(item(page, 'Rename')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(item(page, 'Duplicate')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(menu(page)).toBeHidden()
  expect(await calls(page)).toEqual([['own'], ['action', 'duplicate']])
})

for (const key of ['Shift+F10', 'ContextMenu'])
  test(`${key} opens it on its first item at the middle of the card holding focus; arrows wrap past a disabled item, and Escape returns focus to the card`, async ({
    page,
  }) => {
    await mount(page)
    await card(page, 'Beta').focus()
    await page.keyboard.press(key)
    await expect(item(page, 'Rename')).toBeFocused()
    const beta = (await card(page, 'Beta').boundingBox())!
    near(await corner(page), beta.x + beta.width / 2, beta.y + beta.height / 2)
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
    expect(await calls(page)).toEqual([])
  })

test('Enter or a click runs the action once and closes the menu, Enter returning focus to the card that held it', async ({
  page,
}) => {
  await mount(page)
  await card(page, 'Alpha').focus()
  await page.keyboard.press('Shift+F10')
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
    ['own'],
    ['action', 'duplicate'],
  ])
})

test('a press or a right-click outside closes it, a press returning focus', async ({
  page,
}) => {
  await mount(page)
  await card(page, 'Alpha').focus()
  await page.keyboard.press('Shift+F10')
  await expect(menu(page)).toBeVisible()
  // React Aria lays an underlay over the page, so the press lands on it.
  await page.mouse.click(700, 500)
  await expect(menu(page)).toBeHidden()
  await expect(card(page, 'Alpha')).toBeFocused()
  await page.keyboard.press('Shift+F10')
  await expect(menu(page)).toBeVisible()
  await page.mouse.click(700, 500, { button: 'right' })
  await expect(menu(page)).toBeHidden()
  expect(await calls(page)).toEqual([])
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
    await page.keyboard.press('Shift+F10')
    await expect(item(page, 'Rename')).toBeFocused()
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
