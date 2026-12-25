import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { runsAxe } from './review-desk'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { Menu } from '@metacensus/library-ui'
import { expectFloats } from './rules/floats'
import { expectSaidInWords } from './rules/words'
import { expectInstant, expectOrigin, landed, whole } from './rules/motion'

const actions = {
  trigger: 'Actions',
  items: [
    { id: 'rename', label: 'Rename' },
    { id: 'duplicate', label: 'Duplicate' },
    { id: 'archive', label: 'Archive', disabled: true },
    {
      title: 'Share',
      items: [
        { id: 'link', label: 'Copy link' },
        { id: 'email', label: 'Email' },
      ],
    },
  ],
}

type Mount = {
  /** Draws the trigger as an icon, named `Actions` by `label`. */
  icon?: boolean
  selected?: string[]
  /** The checked id of a single-choice menu. */
  chosen?: string
  align?: 'start' | 'end'
  place?: Record<string, string>
}

/** Mounts the Actions menu between two links, in a box styled `place`, its
 *  calls logged to `window.calls`. Given `selected` or `chosen`, it is
 *  controlled, and each change renders it again with the new set or id. */
const mount = (
  page: Page,
  { icon, selected, chosen, align, place }: Mount = {},
) =>
  page.evaluate(
    ({ actions, icon, selected, chosen, align, place }) => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      const render = (selected?: string[], chosen?: string) =>
        mount(
          h(
            'main',
            null,
            h('h1', null, 'Menu'),
            h('a', { href: '#' }, 'Before'),
            h(
              'div',
              { style: place },
              h(ui.Menu, {
                ...actions,
                ...(icon && { trigger: h(ui.SlidersIcon), label: 'Actions' }),
                align,
                ...(chosen
                  ? {
                      selectionMode: 'single',
                      selected: chosen,
                      onSelectionChange: (id: string) => {
                        calls.push(['choose', id])
                        void render(undefined, id)
                      },
                      onAction: (id: string) => calls.push(['action', id]),
                    }
                  : selected
                    ? {
                        selected,
                        onSelectionChange: (ids: string[]) => {
                          calls.push(['select', ids])
                          void render(ids)
                        },
                      }
                    : {
                        onAction: (id: string) => calls.push(['action', id]),
                      }),
              }),
            ),
            h('a', { href: '#' }, 'After'),
          ),
        )
      return render(selected, chosen)
    },
    { actions, icon, selected, chosen, align, place },
  )

const unhydrated = (page: Page) =>
  page.evaluate(
    (html) => {
      document.getElementById('root')!.innerHTML =
        `<main><h1>Menu</h1>${html}</main>`
    },
    renderToString(createElement(Menu, actions)),
  )

const trigger = (page: Page) => page.getByRole('button', { name: 'Actions' })
const menu = (page: Page) => page.getByRole('menu')
const item = (page: Page, name: string) =>
  page
    .getByRole('menuitem', { name })
    .or(page.getByRole('menuitemcheckbox', { name }))
    .or(page.getByRole('menuitemradio', { name }))
const calls = (page: Page) => page.evaluate(() => window.calls)
const tooltip = (page: Page) => page.locator('.mc-tooltip')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('the trigger names a collapsed menu button, and each opening key lands on its item', async ({
  page,
}) => {
  await mount(page)
  await expect(trigger(page)).toHaveAttribute('aria-haspopup', 'true')
  await expect(trigger(page)).toHaveAttribute('aria-expanded', 'false')
  for (const [key, name] of [
    ['Enter', 'Rename'],
    [' ', 'Rename'],
    ['ArrowDown', 'Rename'],
    ['ArrowUp', 'Email'],
  ] as const) {
    await trigger(page).focus()
    await page.keyboard.press(key === ' ' ? 'Space' : key)
    await expect(menu(page), key).toBeVisible()
    await expect(trigger(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(item(page, name), key).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(menu(page)).toBeHidden()
  }
})

test('arrows wrap and skip a disabled item, Home and End reach the ends, and a letter moves to its item', async ({
  page,
}) => {
  await mount(page)
  await trigger(page).focus()
  await page.keyboard.press('ArrowDown')
  await expect(item(page, 'Archive')).toHaveAttribute('aria-disabled', 'true')
  for (const [key, name] of [
    ['ArrowDown', 'Duplicate'],
    ['ArrowDown', 'Copy link'],
    ['ArrowUp', 'Duplicate'],
    ['End', 'Email'],
    ['ArrowDown', 'Rename'],
    ['ArrowUp', 'Email'],
    ['Home', 'Rename'],
    ['e', 'Email'],
  ] as const) {
    await page.keyboard.press(key)
    await expect(item(page, name), key).toBeFocused()
  }
})

test('Enter or a click runs the action once, closes the menu and returns focus', async ({
  page,
}) => {
  await mount(page)
  await trigger(page).focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(menu(page)).toBeHidden()
  await expect(trigger(page)).toBeFocused()
  await trigger(page).click()
  await item(page, 'Email').click()
  await expect(menu(page)).toBeHidden()
  await expect(trigger(page)).toBeFocused()
  expect(await calls(page)).toEqual([
    ['action', 'duplicate'],
    ['action', 'email'],
  ])
})

test('Escape and a press outside close it and return focus', async ({
  page,
}) => {
  await mount(page)
  await trigger(page).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await expect(menu(page)).toBeHidden()
  await expect(trigger(page)).toBeFocused()
  await trigger(page).focus()
  await page.keyboard.press('Enter')
  await expect(menu(page)).toBeVisible()
  // React Aria lays an underlay over the page, so the press lands on it.
  await page.mouse.click(600, 400)
  await expect(menu(page)).toBeHidden()
  await expect(trigger(page)).toBeFocused()
  expect(await calls(page)).toEqual([])
})

test('with `selected`, items announce their state, a toggle reports the new set, and a click leaves it open', async ({
  page,
}) => {
  await mount(page, { selected: ['rename'] })
  await trigger(page).click()
  await expect(item(page, 'Rename')).toHaveAttribute('aria-checked', 'true')
  await expect(item(page, 'Duplicate')).toHaveAttribute('aria-checked', 'false')
  await item(page, 'Duplicate').click()
  await expect(menu(page)).toBeVisible()
  await expect(item(page, 'Duplicate')).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('Home')
  await page.keyboard.press('Space')
  await expect(menu(page)).toBeVisible()
  await expect(item(page, 'Rename')).toHaveAttribute('aria-checked', 'false')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(menu(page)).toBeHidden()
  await expect(trigger(page)).toBeFocused()
  expect(await calls(page)).toEqual([
    ['select', ['rename', 'duplicate']],
    ['select', ['duplicate']],
    ['select', ['duplicate', 'link']],
  ])
})

test('with `selectionMode="single"`, items are radio choices with one checked, a click or Enter reports the new id and closes, and choosing the checked one calls `onAction` alone', async ({
  page,
}) => {
  await mount(page, { chosen: 'rename' })
  await trigger(page).click()
  await expect(page.getByRole('menuitemradio')).toHaveCount(5)
  await expect(page.getByRole('menuitemcheckbox')).toHaveCount(0)
  await expect(page.getByRole('menuitemradio', { checked: true })).toHaveCount(
    1,
  )
  await expect(item(page, 'Rename')).toHaveAttribute('aria-checked', 'true')
  await expect(item(page, 'Duplicate')).toHaveAttribute('aria-checked', 'false')
  await item(page, 'Duplicate').click()
  await expect(menu(page)).toBeHidden()
  await expect(trigger(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(item(page, 'Duplicate')).toHaveAttribute('aria-checked', 'true')
  await expect(item(page, 'Rename')).toHaveAttribute('aria-checked', 'false')
  await expect(page.getByRole('menuitemradio', { checked: true })).toHaveCount(
    1,
  )
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await expect(menu(page)).toBeHidden()
  await expect(trigger(page)).toBeFocused()
  await trigger(page).click()
  await expect(item(page, 'Email')).toHaveAttribute('aria-checked', 'true')
  await item(page, 'Email').click()
  await expect(menu(page)).toBeHidden()
  await trigger(page).click()
  await expect(item(page, 'Email')).toHaveAttribute('aria-checked', 'true')
  const log = await calls(page)
  // React Aria reports the selection and the action in an order of its own.
  expect(log).toHaveLength(5)
  for (const [i, id] of [
    [0, 'duplicate'],
    [2, 'email'],
  ] as const)
    expect(log.slice(i, i + 2)).toEqual(
      expect.arrayContaining([
        ['action', id],
        ['choose', id],
      ]),
    )
  expect(log[4]).toEqual(['action', 'email'])
})

test('a section is a group named by its title', async ({ page }) => {
  await mount(page)
  await trigger(page).click()
  const share = page.getByRole('group', { name: 'Share' })
  await expect(share.getByRole('menuitem')).toHaveCount(2)
})

test('the panel opens at the end of the body, at the popover layer', async ({
  page,
}) => {
  await mount(page)
  await trigger(page).click()
  const panel = page.locator('.mc-popover')
  await expect(panel).toHaveCSS('z-index', '200')
  expect(
    await panel.evaluate((el) =>
      Boolean(
        document.getElementById('root')!.compareDocumentPosition(el) &
        Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ),
  ).toBe(true)
})

test('the panel lines up at `align="end"` at 640px wide, keeps 12px from the edges of a 320px viewport, and flips above a trigger near the bottom', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 480 })
  const open = async (props: Mount) => {
    // The panel before shrinks out first.
    await landed(page)
    await mount(page, props)
    await trigger(page).click()
    await expect(menu(page)).toBeVisible()
    await whole(page.locator('.mc-popover'))
    return {
      panel: (await page.locator('.mc-popover').boundingBox())!,
      opener: (await trigger(page).boundingBox())!,
    }
  }
  // Half a pixel for subpixel layout.
  const clear = (panel: {
    x: number
    y: number
    width: number
    height: number
  }) => {
    for (const gap of [
      panel.x,
      panel.y,
      320 - panel.x - panel.width,
      480 - panel.y - panel.height,
    ])
      expect(gap).toBeGreaterThanOrEqual(11.5)
  }

  // Room for the 320px floor beside the trigger's end.
  await page.setViewportSize({ width: 640, height: 480 })
  const end = await open({
    align: 'end',
    place: { position: 'fixed', top: '40px', right: '24px' },
  })
  expect(
    Math.abs(end.panel.x + end.panel.width - end.opener.x - end.opener.width),
  ).toBeLessThanOrEqual(1)
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 320, height: 480 })

  const edge = await open({
    align: 'end',
    place: { position: 'fixed', top: '40px', right: '0' },
  })
  clear(edge.panel)
  await page.keyboard.press('Escape')

  const low = await open({ place: { position: 'fixed', bottom: '4px' } })
  expect(low.panel.y + low.panel.height).toBeLessThanOrEqual(low.opener.y)
  clear(low.panel)
})

const ring = (page: Page) =>
  page.evaluate(() => {
    const s = getComputedStyle(document.activeElement!)
    return [s.outlineStyle, s.outlineWidth]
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

for (const [form, props] of [
  ['', {}],
  [' with `selected`', { selected: ['rename'] }],
  [' with `selectionMode="single"`', { chosen: 'rename' }],
] as [string, Mount][])
  test(`axe passes closed and open${form}, in light and dark, with the ring on the trigger and the focused item`, async ({
    page,
  }) => {
    await mount(page, props)
    await schemes(page, async (scheme) => {
      await page.keyboard.press('Escape')
      // Closed before the trigger takes focus, or the closing menu returns
      // focus over it.
      await expect(menu(page)).toHaveCount(0)
      await trigger(page).focus()
      expect(await ring(page), scheme).toEqual(['solid', '2px'])
      if (runsAxe(page))
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual(
          [],
        )
      await page.keyboard.press('ArrowDown')
      await expect(item(page, 'Rename')).toBeFocused()
      await landed(page)
      expect(await ring(page), scheme).toEqual(['solid', '2px'])
      // The open panel hides the page, and its main with it.
      if (runsAxe(page))
        expect(
          (
            await new AxeBuilder({ page })
              .disableRules(['region', 'landmark-one-main'])
              .analyze()
          ).violations,
        ).toEqual([])
    })
  })

test('before hydration, axe passes on the collapsed trigger in light and dark', async ({
  page,
}) => {
  await unhydrated(page)
  await expect(trigger(page)).toHaveAttribute('aria-expanded', 'false')
  await schemes(page, async () => {
    if (runsAxe(page))
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  })
})

for (const scheme of ['light', 'dark'] as const)
  test(`its panel floats on the float tokens in ${scheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await mount(page)
    await trigger(page).click()
    await expectFloats(page.locator('.mc-popover'), scheme)
  })

test('a selected item says it is checked in words, and one that is not does not', async ({
  page,
}) => {
  await mount(page, { selected: ['rename'] })
  await trigger(page).click()
  await expectSaidInWords(item(page, 'Rename'), ['Rename', 'checked'])
  await expect(
    expectSaidInWords(item(page, 'Duplicate'), 'checked'),
  ).rejects.toThrow(/said in words/)
})

test('a single choice says it is checked in words, and one that is not does not', async ({
  page,
}) => {
  await mount(page, { chosen: 'rename' })
  await trigger(page).click()
  await expectSaidInWords(item(page, 'Rename'), ['Rename', 'checked'])
  await expect(
    expectSaidInWords(item(page, 'Duplicate'), 'checked'),
  ).rejects.toThrow(/said in words/)
})

test('given `label`, the trigger shows it as a Tooltip on focus and hover, named by it alone, and opens the menu', async ({
  page,
}) => {
  await mount(page, { icon: true })
  await trigger(page).focus()
  await expect(tooltip(page)).toHaveText('Actions')
  await expect(trigger(page)).toHaveAccessibleName('Actions')
  await expect(trigger(page)).toHaveAccessibleDescription('')
  await page.keyboard.press('Enter')
  await expect(menu(page)).toBeVisible()
  await expect(tooltip(page)).toBeHidden()
  await page.keyboard.press('Escape')
  await trigger(page).blur()
  // React Aria counts a hover once the pointer has moved on the page.
  await page.mouse.move(1, 1)
  await trigger(page).hover()
  await expect(tooltip(page)).toHaveText('Actions')
  await page.mouse.move(1, 1)
  await expect(tooltip(page)).toBeHidden()
})

test('without `label`, the trigger shows no Tooltip', async ({ page }) => {
  await mount(page)
  await trigger(page).focus()
  await page.mouse.move(1, 1)
  await trigger(page).hover()
  // Longer than the 400 ms a tooltip waits for the pointer.
  await page.waitForTimeout(800)
  await expect(tooltip(page)).toHaveCount(0)
})

test(
  'axe passes with the tooltip shown, in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await mount(page, { icon: true })
    await trigger(page).focus()
    await expect(tooltip(page)).toBeVisible()
    await expect(tooltip(page)).not.toHaveAttribute('data-entering')
    await schemes(page, async (scheme) => {
      expect(
        (await new AxeBuilder({ page }).analyze()).violations,
        scheme,
      ).toEqual([])
    })
  },
)

test('its panel is 320 to 480px wide', async ({ page }) => {
  await mount(page)
  await trigger(page).click()
  const panel = page.locator('.mc-popover')
  await expect(menu(page)).toBeVisible()
  await landed(page)
  expect((await panel.boundingBox())!.width).toBeGreaterThanOrEqual(319.5)
  expect((await panel.boundingBox())!.width).toBeLessThanOrEqual(480.5)
})

test('an item draws its icon, its description under its label, and its shortcut at the end; danger items gather in a last section', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(ui.Menu, {
        trigger: 'Actions',
        items: [
          { id: 'delete', label: 'Delete', danger: true },
          {
            id: 'rename',
            label: 'Rename',
            icon: h(ui.PlusIcon),
            description: 'Everyone sees it.',
            shortcut: 'R',
          },
          {
            title: 'Share',
            items: [
              { id: 'link', label: 'Copy link' },
              { id: 'revoke', label: 'Revoke link', danger: true },
            ],
          },
        ],
      }),
    )
  })
  await trigger(page).click()
  const rename = item(page, 'Rename')
  // React Aria describes an item by its description, then its shortcut.
  await expect(rename).toHaveAccessibleDescription('Everyone sees it. R')
  await expect(rename.locator('kbd')).toHaveText('R')
  await expect(rename.locator('svg')).toHaveCount(1)
  await expect(menu(page).getByRole('menuitem')).toHaveText([
    /Rename/,
    'Copy link',
    'Delete',
    'Revoke link',
  ])
  const last = menu(page).locator('section').last()
  await expect(last.getByRole('menuitem')).toHaveText(['Delete', 'Revoke link'])
  await expect(last).toHaveCSS('border-top-style', 'solid')
  const garnet = await page.evaluate(() => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--mc-tint-red-ink)'
    document.body.append(probe)
    const colour = getComputedStyle(probe).color
    probe.remove()
    return colour
  })
  await expect(item(page, 'Delete')).toHaveCSS('color', garnet)
})

test('the trigger’s chevron points down, and up while the menu is open', async ({
  page,
}) => {
  await mount(page)
  const chevron = trigger(page).locator('.mc-menu-chevron')
  await expect(chevron).toHaveCSS('rotate', '90deg')
  await trigger(page).click()
  await landed(page)
  await expect(chevron).toHaveCSS('rotate', '270deg')
})

test('the panel grows from the trigger, and a menu opened from the keyboard lands at once', async ({
  page,
}) => {
  // grow.spec holds the fade every panel keeps under reduced motion.
  await mount(page)
  await trigger(page).click()
  const panel = page.locator('.mc-popover')
  await expectOrigin(panel)
  await landed(page)
  await page.keyboard.press('Escape')
  await expect(menu(page)).toBeHidden()
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await trigger(page).focus()
  await page.keyboard.press('Enter')
  await expect(menu(page)).toBeVisible()
  await expectInstant(panel)
})
