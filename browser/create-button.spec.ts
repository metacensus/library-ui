import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { runsAxe } from './review-desk'
import { HOVER_DELAY } from '../packages/library-ui/src/input/app/panel.js'
import { contrast, drawn } from './rules/contrast'
import { expectFadeOnly, landed, stops, whole } from './rules/motion'
import { focusByKeyboard } from './rules/ring'

type Opts = {
  rows?: number
  footer?: boolean
  display?: boolean
  href?: boolean
}

/** Mounts a page of rows longer than the viewport, a CreateButton in its
 *  PageHeader's action, and a centred and an edge Dialog, each opened as its parent
 *  would: by mounting again with it open. */
async function mount(page: Page, opts: Opts = {}) {
  await page.evaluate(({ rows = 60, footer, display, href }) => {
    const { ui, h, mount } = window.harness
    window.calls = []
    document.body.style.background = 'var(--mc-ground)'
    document.body.style.color = 'var(--mc-ink)'
    const Toaster = () => {
      ;(window as unknown as { toast: unknown }).toast = ui.useToast()
      return null
    }
    const render = (open: 'dialog' | 'drawer' | null) =>
      mount(
        h(
          ui.ToastProvider,
          null,
          h(
            'main',
            null,
            h(ui.PageHeader, {
              title: 'People',
              action: href
                ? h(ui.CreateButton, {
                    label: 'New person',
                    href: '/new',
                    className: 'mine',
                    linkProps: {
                      'aria-describedby': 'x',
                      className: 'theirs',
                      onClick: (e: { preventDefault(): void }) => {
                        e.preventDefault()
                        window.calls.push(['link'])
                      },
                    } as never,
                  })
                : h(ui.CreateButton, {
                    label: 'New person',
                    onPress: () => {
                      window.calls.push(['press'])
                      void render('dialog')
                    },
                  }),
            }),
            h(ui.Button, { variant: 'secondary' }, 'Plain'),
            h(ui.Menu, {
              trigger: 'Open menu',
              items: [{ id: 'rename', label: 'Rename' }],
            }),
            h(ui.Popover, {
              trigger: 'Open popover',
              children: h('p', null, 'Counts.'),
            }),
            h(
              ui.Button,
              {
                id: 'drawer-opener',
                variant: 'secondary',
                onClick: () => void render('drawer'),
              },
              'Open drawer',
            ),
            h(
              'ul',
              null,
              ...Array.from({ length: rows }, (_, i) =>
                h('li', { key: i, className: 'row-item' }, `Row ${i + 1}`),
              ),
            ),
            h(
              ui.Dialog,
              {
                title: 'New person',
                open: open === 'dialog',
                onClose: () => void render(null),
              },
              h('p', null, 'Body'),
            ),
            h(
              ui.Dialog,
              {
                side: 'end',
                title: 'Drawer',
                open: open === 'drawer',
                onClose: () => void render(null),
              },
              h('p', null, 'Body'),
            ),
            h(Toaster),
          ),
          footer && h(ui.Footer),
          display && h(ui.DisplayControls),
        ),
      )
    return render(null)
  }, opts)
}

const control = (page: Page) => page.locator('.mc-create-button-action')
const named = (page: Page) => page.getByRole('button', { name: 'New person' })
const toEnd = (page: Page) =>
  page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))

const tooltip = (page: Page) => page.locator('.mc-tooltip')
const apart = (
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) =>
  a.x >= b.x + b.width ||
  b.x >= a.x + a.width ||
  a.y >= b.y + b.height ||
  b.y >= a.y + a.height

// Below 48rem of viewport it docks to the corner; a desktop test sets its own.
test.use({ viewport: { width: 375, height: 700 } })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('from 48rem it is a primary Button in the PageHeader, its plus before its words', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await mount(page)
  await expect(named(page)).toHaveClass(/mc-button-primary/)
  await expect(control(page)).toHaveCSS('position', 'static')
  const header = (await page.locator('.mc-page-header').boundingBox())!
  const box = (await named(page).boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(header.y + header.height)
  const label = (await page.locator('.mc-create-button-label').boundingBox())!
  const icon = (await named(page).locator('svg').boundingBox())!
  expect(label.width).toBeGreaterThan(20)
  expect(icon.x + icon.width).toBeLessThanOrEqual(label.x)
})

test('below 48rem it grows in from the corner, only fading under reduced motion', async ({
  page,
}) => {
  await mount(page)
  expect(
    await control(page).evaluate((el) => getComputedStyle(el).transformOrigin),
  ).toBe('56px 56px')
  await stops(page, async () => {
    // Mounted again, it enters again.
    await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>(
        '.mc-create-button-action',
      )!
      el.style.animation = 'none'
      void el.offsetWidth
      el.style.animation = ''
    })
    await expectFadeOnly(control(page))
  })
})

for (const scheme of ['light', 'dark'] as const)
  test.describe(scheme, () => {
    test.beforeEach(({ page }) => page.emulateMedia({ colorScheme: scheme }))

    test('it floats 16px from the viewport corner, a 56px round button raised off the page', async ({
      page,
    }) => {
      await mount(page)
      await landed(page)
      for (const y of [0, 800]) {
        await page.evaluate((y) => window.scrollTo(0, y), y)
        const got = await control(page).evaluate((el) => {
          const box = el.getBoundingClientRect()
          const cs = getComputedStyle(el)
          const shadow = cs.boxShadow
          return {
            end: document.documentElement.clientWidth - box.right,
            bottom: window.innerHeight - box.bottom,
            height: box.height,
            width: box.width,
            radius: parseFloat(cs.borderTopLeftRadius),
            shadow,
          }
        })
        expect(got.end).toBeCloseTo(16, 1)
        expect(got.bottom).toBeCloseTo(16, 1)
        expect([got.width, got.height]).toEqual([56, 56])
        expect(got.radius).toBeGreaterThanOrEqual(28)
        expect(got.shadow).not.toBe('none')
      }
    })

    test('words and fill are 4.5:1, the focus ring and the ground 3:1, and in dark the edge too; axe is clean', async ({
      page,
    }) => {
      await mount(page)
      const button = control(page)
      const [ink, fill, ring, ground, edge] = await drawn(button, [
        'color',
        'background-color',
        'var(--mc-ink-accent)',
        'var(--mc-ground)',
        'border-top-color',
      ])
      expect(contrast(ink!, fill!)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(ring!, ground!)).toBeGreaterThanOrEqual(3)
      if (scheme === 'dark')
        expect(contrast(edge!, ground!)).toBeGreaterThanOrEqual(3)
      await focusByKeyboard(button)
      const outline = await button.evaluate((el) => {
        const cs = getComputedStyle(el)
        return [cs.outlineStyle, cs.outlineWidth]
      })
      expect(outline).toEqual(['solid', '2px'])
      const [focused, accent] = await drawn(button, [
        'outline-color',
        'var(--mc-ink-accent)',
      ])
      expect(focused).toEqual(accent)
      // Focus shows the Tooltip, which axe reads once it has grown in.
      await whole(tooltip(page))
      if (runsAxe(page)) {
        const results = await new AxeBuilder({ page }).analyze()
        expect(results.violations).toEqual([])
      }
    })
  })

test.describe('its name', () => {
  test('onPress fires once on a click and once on Enter', async ({ page }) => {
    await mount(page)
    await named(page).click()
    expect(await page.evaluate(() => window.calls.length)).toBe(1)
    await page.keyboard.press('Escape')
    await named(page).focus()
    await page.keyboard.press('Enter')
    expect(await page.evaluate(() => window.calls.length)).toBe(2)
  })

  test('with href it is a link; linkProps reach it and its own class wins', async ({
    page,
  }) => {
    await mount(page, { href: true })
    const link = page.getByRole('link', { name: 'New person' })
    await expect(link).toHaveAttribute('href', '/new')
    await expect(link).toHaveAttribute('aria-describedby', 'x')
    await expect(link).toHaveClass(/mc-create-button-action/)
    await expect(link).toHaveClass(/mine/)
    await expect(link).not.toHaveClass(/theirs/)
    await link.click()
    expect(await page.evaluate(() => window.calls)).toEqual([['link']])
  })

  test('at 375px it is the icon alone, 56 by 56, named and inside the viewport; at 1280px the label shows', async ({
    page,
  }) => {
    await mount(page)
    await landed(page)
    const box = (await named(page).boundingBox())!
    expect([box.width, box.height]).toEqual([56, 56])
    expect(box.x + box.width).toBeLessThanOrEqual(375)
    await expect(page.locator('.mc-create-button-label')).toHaveCSS(
      'clip-path',
      /inset/,
    )
    await page.setViewportSize({ width: 1280, height: 700 })
    expect((await named(page).boundingBox())!.width).toBeGreaterThan(56)
    const label = (await page.locator('.mc-create-button-label').boundingBox())!
    expect(label.width).toBeGreaterThan(20)
  })
})

test.describe('docked, its words are a Tooltip', () => {
  for (const width of [375, 320])
    test(`at ${width}px keyboard focus and hover show it, inside the viewport and clear of DisplayControls`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 568 })
      await mount(page, { display: true })
      await landed(page)
      await named(page).focus()
      await expect(tooltip(page)).toHaveText('New person')
      await expect(named(page)).toHaveAccessibleName('New person')
      await expect(named(page)).toHaveAccessibleDescription('')
      const tip = (await tooltip(page).boundingBox())!
      const display = (await page.locator('.mc-display').boundingBox())!
      expect(apart(tip, display)).toBe(true)
      expect(tip.x).toBeGreaterThanOrEqual(0)
      expect(tip.x + tip.width).toBeLessThanOrEqual(width)
      await named(page).blur()
      await expect(tooltip(page)).toBeHidden()
      // React Aria counts a hover once the pointer has moved on the page.
      await page.mouse.move(1, 1)
      await named(page).hover()
      await expect(tooltip(page)).toHaveText('New person')
      await page.mouse.move(1, 1)
      await expect(tooltip(page)).toBeHidden()
    })

  test('an open Tooltip closes as the viewport widens past 48rem, and focus stays', async ({
    page,
  }) => {
    await mount(page)
    await named(page).focus()
    await expect(tooltip(page)).toHaveText('New person')
    await page.setViewportSize({ width: 1280, height: 700 })
    await expect(tooltip(page)).toBeHidden()
    await expect(named(page)).toBeFocused()
  })

  test('from 48rem, where the words show, focus shows no Tooltip', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await mount(page)
    await named(page).focus()
    await expect(named(page)).toBeFocused()
    await expect(tooltip(page)).toHaveCount(0)
  })

  test.describe('under touch emulation', () => {
    test.use({ hasTouch: true })

    for (const href of [false, true]) {
      const role = href ? 'link' : 'button'
      test(`a tap on its ${role} shows no Tooltip`, async ({
        page,
        browserName,
      }) => {
        test.skip(browserName === 'firefox', 'Firefox emulates no touch screen')
        await mount(page, { href })
        await landed(page)
        await page.getByRole(role, { name: 'New person' }).tap()
        expect(await page.evaluate(() => window.calls)).toEqual([
          [href ? 'link' : 'press'],
        ])
        // Past the hover delay by a margin for a loaded runner's timers, so a
        // Tooltip a tap opened would have shown.
        await page.waitForTimeout(HOVER_DELAY + 200)
        await expect(tooltip(page)).toBeHidden()
      })
    }
  })
})

test.describe('it stays out of the way', () => {
  test('the last row ends above it at full scroll', async ({ page }) => {
    await mount(page)
    await toEnd(page)
    const last = (await page.locator('.row-item').last().boundingBox())!
    const box = (await control(page).boundingBox())!
    expect(last.y + last.height).toBeLessThanOrEqual(box.y)
  })

  test('a Footer after the rows has its last line above it', async ({
    page,
  }) => {
    await mount(page, { footer: true })
    await toEnd(page)
    const foot = await page.locator('.mc-footer').evaluate((el) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      return range.getBoundingClientRect().bottom
    })
    const box = (await control(page).boundingBox())!
    expect(foot).toBeLessThanOrEqual(box.y)
  })

  test('at 320px it does not meet DisplayControls', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await mount(page, { display: true })
    const a = (await control(page).boundingBox())!
    const b = (await page.locator('.mc-display').boundingBox())!
    expect(apart(a, b)).toBe(true)
    expect(a.x + a.width).toBeLessThanOrEqual(320)
  })
})

test.describe('it hides behind overlays', () => {
  test('a Dialog opened from it hides it, and closing shows it with focus back', async ({
    page,
  }) => {
    await mount(page)
    // Safari does not focus a button on a click, so the opener is focused first.
    await named(page).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'New person' })).toBeVisible()
    await expect(control(page)).toBeHidden()
    await page.keyboard.press('Escape')
    await expect(control(page)).toBeVisible()
    await expect(named(page)).toBeFocused()
  })

  test('an edge Dialog hides it, and closing shows it again', async ({
    page,
  }) => {
    await mount(page)
    await page.locator('#drawer-opener').click()
    await expect(page.getByRole('dialog', { name: 'Drawer' })).toBeVisible()
    await expect(control(page)).toBeHidden()
    await page.keyboard.press('Escape')
    await expect(control(page)).toBeVisible()
  })

  // React Aria's modal popover marks everything outside it `inert`.
  for (const [opener, role, name] of [
    ['Open menu', 'menu', 'Open menu'],
    ['Open popover', 'dialog', 'Open popover'],
  ] as const)
    test(`a ${role === 'menu' ? 'Menu' : 'Popover'} hides it, and closing shows it again`, async ({
      page,
    }) => {
      await mount(page)
      await page.getByRole('button', { name: opener }).click()
      await expect(page.getByRole(role, { name })).toBeVisible()
      await expect(control(page)).toBeHidden()
      await page.keyboard.press('Escape')
      await expect(control(page)).toBeVisible()
    })

  test('a toast stacks above it', async ({ page }) => {
    await mount(page)
    await page.evaluate(() =>
      (
        window as unknown as {
          toast: { show(t: { id: string; title: string }): void }
        }
      ).toast.show({ id: 't', title: 'Saved' }),
    )
    const toast = page.getByRole('region', { name: 'Notifications' })
    await expect(toast).toContainText('Saved')
    const t = (await toast.boundingBox())!
    const box = (await control(page).boundingBox())!
    expect(t.y + t.height).toBeLessThanOrEqual(box.y)
  })
})
