import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { runsAxe } from './review-desk'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { Popover } from '@metacensus/library-ui'
import { expectFloats } from './rules/floats'
import { expectRingInside } from './rules/ring'
import {
  expectFadeOnly,
  expectInstant,
  expectOrigin,
  hold,
  landed,
  release,
  stops,
  whole,
} from './rules/motion'

export function typeChecks(ui: typeof window.harness.ui) {
  const opener = createElement('button')
  // @ts-expect-error an opener's panel is named by `label`
  ui.Popover({ opener, children: 'Text' })
  // @ts-expect-error an opener replaces the trigger
  ui.Popover({ opener, label: 'Year', trigger: 'About', children: 'Text' })
  // @ts-expect-error an opener takes no button variant
  ui.Popover({ opener, label: 'Year', variant: 'primary', children: 'Text' })
  // @ts-expect-error a Menu opens from its trigger alone
  ui.Menu({ opener, label: 'Year', trigger: 'Actions', items: [] })
}

type Mount = {
  /** Draws the trigger as an icon; give it a `label`. */
  icon?: boolean
  label?: string
  align?: 'start' | 'end'
  place?: Record<string, string>
}

/** Mounts a Popover holding a paragraph and two links, between two links, in
 *  a box styled `place`. */
const mount = (page: Page, { icon, label, align, place }: Mount = {}) =>
  page.evaluate(
    ({ icon, label, align, place }) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Popover'),
          h('a', { href: '#' }, 'Before'),
          h(
            'div',
            { style: place },
            h(ui.Popover, {
              trigger: icon ? h(ui.SlidersIcon) : 'About',
              label,
              align,
              className: 'probe',
              children: [
                h(
                  'p',
                  { key: 'p' },
                  'Counts are drawn from the public tables.',
                ),
                h('a', { key: 'a', href: '#a' }, 'Method'),
                h('a', { key: 'b', href: '#b' }, 'Sources'),
              ],
            }),
          ),
          h('a', { href: '#' }, 'After'),
        ),
      )
    },
    { icon, label, align, place },
  )

const unhydrated = (page: Page) =>
  page.evaluate(
    (html) => {
      document.getElementById('root')!.innerHTML =
        `<main><h1>Popover</h1>${html}</main>`
    },
    renderToString(
      createElement(Popover, { trigger: 'About', children: 'Text' }),
    ),
  )

/** Mounts a Popover opened from a bare button outside the Tab order, as a
 *  grid's cell holds one, in a `div` that records each key it hears, between
 *  two links. Given `openerLabel`, the button shows an icon alone. */
const mountOpener = (page: Page, openerLabel?: string) =>
  page.evaluate((openerLabel) => {
    const { ui, h, mount } = window.harness
    window.calls = []
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Popover'),
        h('a', { href: '#' }, 'Before'),
        h(
          'div',
          { onKeyDown: (e: KeyboardEvent) => window.calls.push([e.key]) },
          h(ui.Popover, {
            opener: openerLabel
              ? h(
                  'button',
                  { tabIndex: -1, 'data-own': 'kept' },
                  h(ui.SlidersIcon),
                )
              : h(
                  'button',
                  {
                    tabIndex: -1,
                    'aria-label': 'Sort and filter Year',
                    style: { all: 'unset' },
                  },
                  'Year',
                ),
            label: 'Year',
            openerLabel,
            children: h('a', { href: '#a' }, 'Method'),
          }),
        ),
        h('a', { href: '#' }, 'After'),
      ),
    )
  }, openerLabel)

const unhydratedOpener = (page: Page) =>
  page.evaluate(
    (html) => {
      document.getElementById('root')!.innerHTML =
        `<main><h1>Popover</h1>${html}</main>`
    },
    renderToString(
      createElement(Popover, {
        opener: createElement('button', {
          'aria-label': 'Sort and filter Year',
        }),
        label: 'Year',
        children: 'Text',
      }),
    ),
  )

const trigger = (page: Page) => page.locator('button.mc-button')
const opener = (page: Page) =>
  page.getByRole('button', { name: 'Sort and filter Year' })
const dialog = (page: Page) => page.getByRole('dialog')
const link = (page: Page, name: string) => page.getByRole('link', { name })
const tooltip = (page: Page) => page.locator('.mc-tooltip')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('its dialog is named by the trigger or its label, takes focus and keeps Tab inside', async ({
  page,
}) => {
  await mount(page)
  await expect(trigger(page)).toHaveAttribute('aria-haspopup', 'dialog')
  await expect(trigger(page)).toHaveAttribute('aria-expanded', 'false')
  await trigger(page).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'About' })).toBeFocused()
  // React Aria moves Tab itself while it holds focus, in WebKit too.
  for (const name of ['Method', 'Sources', 'Method']) {
    await page.keyboard.press('Tab')
    await expect(link(page, name)).toBeFocused()
  }
  await page.keyboard.press('Escape')
  await mount(page, { label: 'More about the counts' })
  await trigger(page).click()
  await expect(
    page.getByRole('dialog', { name: 'More about the counts' }),
  ).toBeVisible()
})

test('its panel grows from the trigger, by a fade alone under each stop, and opened by a key lands at once', async ({
  page,
}) => {
  await mount(page)
  const panel = page.locator('.mc-popover')
  await hold(page)
  await trigger(page).click()
  await expect(page.locator('.mc-grow[data-entering]')).toHaveCount(1)
  await expectOrigin(panel)
  await release(page)
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  await stops(page, async () => {
    await hold(page)
    await trigger(page).click()
    await expect(page.locator('.mc-grow[data-entering]')).toHaveCount(1)
    await expectFadeOnly(panel)
    await release(page)
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()
  })
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await trigger(page).focus()
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toBeVisible()
  await expectInstant(panel)
})

test('its panel pads its sides more than its top and bottom', async ({
  page,
}) => {
  await mount(page)
  await trigger(page).click()
  await expect(dialog(page)).toBeVisible()
  expect(
    await dialog(page).evaluate((el) => getComputedStyle(el).padding),
  ).toBe('12px 20px')
})

test('Escape and a press outside close it and return focus', async ({
  page,
}) => {
  await mount(page)
  await trigger(page).focus()
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  await expect(trigger(page)).toBeFocused()
  await trigger(page).focus()
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toBeVisible()
  // React Aria lays an underlay over the page, so the press lands on it.
  await page.mouse.click(600, 400)
  await expect(dialog(page)).toBeHidden()
  await expect(trigger(page)).toBeFocused()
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
    await expect(dialog(page)).toBeVisible()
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

/** Waits for the fade, which axe would read as low contrast. */
const settled = (page: Page) =>
  page.waitForFunction(() => document.getAnimations().length === 0)

/** Sets each scheme on the page and runs axe in it, less the rules `skip`. */
const axe = async (page: Page, skip: string[] = []) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.evaluate(() => {
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
    })
    const { violations } = await new AxeBuilder({ page })
      .disableRules(skip)
      .analyze()
    expect(violations, scheme).toEqual([])
  }
}

test(
  'axe passes closed and open, in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await mount(page)
    await axe(page)
    await trigger(page).click()
    await expect(dialog(page)).toBeVisible()
    await settled(page)
    // `region` flags React Aria's `display: contents` portal wrapper, which
    // holds the open dialog at the end of the body, outside the page's
    // landmarks, while the page behind it is inert, and `landmark-one-main`
    // finds no main in the page it hides. The closed run checks both.
    await axe(page, ['region', 'landmark-one-main'])
  },
)

test('given `label`, the trigger shows it as a Tooltip on focus and hover, named by it alone, and opens the dialog', async ({
  page,
}) => {
  await mount(page, { icon: true, label: 'More about the counts' })
  await trigger(page).focus()
  await expect(tooltip(page)).toHaveText('More about the counts')
  await expect(trigger(page)).toHaveAccessibleName('More about the counts')
  await expect(trigger(page)).toHaveAccessibleDescription('')
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toBeVisible()
  await expect(tooltip(page)).toBeHidden()
  await page.keyboard.press('Escape')
  await trigger(page).blur()
  // React Aria counts a hover once the pointer has moved on the page.
  await page.mouse.move(1, 1)
  await trigger(page).hover()
  await expect(tooltip(page)).toHaveText('More about the counts')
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
    await mount(page, { icon: true, label: 'More about the counts' })
    await trigger(page).focus()
    await expect(tooltip(page)).toBeVisible()
    await expect(tooltip(page)).not.toHaveAttribute('data-entering')
    await axe(page)
  },
)

test(
  'before hydration, axe passes on the collapsed trigger in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await unhydrated(page)
    await expect(trigger(page)).toHaveAttribute('aria-expanded', 'false')
    await axe(page)
  },
)

for (const scheme of ['light', 'dark'] as const)
  test(`its panel floats on the float tokens in ${scheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await mount(page)
    await trigger(page).click()
    await expectFloats(page.locator('.mc-popover'), scheme)
  })

test('a full-width field and an edge-flush button keep their whole focus ring inside the panel, at a 12px root font', async ({
  page,
}) => {
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '12px'
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(ui.Popover, {
          trigger: 'About',
          children: [
            h(ui.Field, {
              key: 'f',
              children: [
                h(ui.Label, { key: 'l' }, 'Name'),
                h(ui.Input, { key: 'i' }),
              ],
            }),
            h(ui.Button, { key: 'b' }, 'Save'),
          ],
        }),
      ),
    )
  })
  await trigger(page).click()
  await expect(dialog(page)).toBeVisible()
  for (const control of [
    dialog(page).getByRole('textbox', { name: 'Name' }),
    dialog(page).getByRole('button', { name: 'Save' }),
  ])
    await expectRingInside(control, '.mc-popover')
})

/** The panel's computed width once open, at a viewport `width` wide. */
const panelWidth = async (page: Page, width: number, wide?: boolean) => {
  await page.setViewportSize({ width, height: 600 })
  await mount(page)
  if (wide) await page.addStyleTag({ content: '.probe { inline-size: 900px }' })
  await trigger(page).click()
  await expect(dialog(page)).toBeVisible()
  // Read once grown in: WebKit can place the panel a frame before its
  // entrance starts, which `landed` would not wait for.
  await whole(page.locator('.mc-popover'))
  return (await page.locator('.mc-popover').boundingBox())!.width
}

test('its panel is at least 320px and at most 480px wide, and fits a narrower viewport', async ({
  page,
}) => {
  expect(await panelWidth(page, 1024)).toBeGreaterThanOrEqual(319.5)
  await page.goto('/')
  expect(await panelWidth(page, 1024, true)).toBeLessThanOrEqual(480.5)
  await page.goto('/')
  expect(await panelWidth(page, 300)).toBeLessThanOrEqual(276.5)
})

test(
  'once it has entered, axe passes with the panel open in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await mount(page)
    await trigger(page).click()
    await expect(dialog(page)).toBeVisible()
    await settled(page)
    await axe(page, ['region', 'landmark-one-main'])
  },
)

test('a function child closes the panel and returns focus to the trigger', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(ui.Popover, {
          trigger: 'Actions',
          children: (close: () => void) =>
            h('button', { onClick: close }, 'Done'),
        }),
      ),
    )
  })
  await trigger(page).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(trigger(page)).toBeFocused()
})

test('a function child inside a popover closes its focus mode and leaves the panel open', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(ui.Popover, {
          trigger: 'Outer',
          children: h(ui.Popover, {
            trigger: 'Inner',
            children: (close: () => void) =>
              h('button', { onClick: close }, 'Done'),
          }),
        }),
      ),
    )
  })
  await page.getByRole('button', { name: 'Outer' }).click()
  await page.getByRole('button', { name: 'Inner' }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('button', { name: 'Done' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Inner' })).toBeFocused()
  await expect(page.getByRole('dialog')).toHaveCount(1)
})

test('an opener opens it by Enter, its dialog named by `label`, and Escape returns focus to it', async ({
  page,
}) => {
  await mountOpener(page)
  await expect(opener(page)).toHaveAttribute('aria-haspopup', 'dialog')
  await opener(page).focus()
  await page.keyboard.press('Enter')
  const year = page.getByRole('dialog', { name: 'Year' })
  await expect(year).toBeFocused()
  await expect(opener(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(opener(page)).toHaveAttribute(
    'aria-controls',
    (await year.getAttribute('id'))!,
  )
  await page.keyboard.press('Escape')
  await expect(year).toBeHidden()
  await expect(opener(page)).toBeFocused()
  await expect(opener(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(opener(page)).not.toHaveAttribute('aria-controls')
  await expect(opener(page)).toHaveAttribute('tabindex', '-1')
})

test('an opener opens it by a click, and a press outside returns focus to it', async ({
  page,
}) => {
  await mountOpener(page)
  await opener(page).click()
  await expect(dialog(page)).toBeVisible()
  await page.mouse.click(600, 400)
  await expect(dialog(page)).toBeHidden()
  await expect(opener(page)).toBeFocused()
})

test('an opener keeps its own `tabIndex` and lets arrow keys through', async ({
  page,
  browserName,
}) => {
  await mountOpener(page)
  await link(page, 'Before').focus()
  // WebKit tabs to buttons and links only with Alt.
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  await expect(link(page, 'After')).toBeFocused()
  await opener(page).focus()
  await page.keyboard.press('ArrowRight')
  expect(await page.evaluate(() => window.calls)).toContainEqual(['ArrowRight'])
})

test('given `openerLabel`, an opener lets keys it does not handle reach an ancestor', async ({
  page,
}) => {
  await mountOpener(page, 'Sort and filter Year')
  await opener(page).focus()
  await expect(tooltip(page)).toBeVisible()
  await page.keyboard.press('ArrowDown')
  expect(await page.evaluate(() => window.calls)).toContainEqual(['ArrowDown'])
})

test('given `openerLabel`, an opener is named by it and shows it as a Tooltip on focus and hover, on one Tab stop with its own props', async ({
  page,
  browserName,
}) => {
  await mountOpener(page, 'Sort and filter Year')
  await expect(opener(page)).toHaveAccessibleName('Sort and filter Year')
  await expect(opener(page)).toHaveAccessibleDescription('')
  await expect(opener(page)).toHaveAttribute('tabindex', '-1')
  await expect(opener(page)).toHaveAttribute('data-own', 'kept')
  await link(page, 'Before').focus()
  // WebKit tabs to buttons and links only with Alt.
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  await expect(link(page, 'After')).toBeFocused()
  await opener(page).focus()
  await expect(tooltip(page)).toHaveText('Sort and filter Year')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Year' })).toBeFocused()
  await expect(tooltip(page)).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(opener(page)).toBeFocused()
  await opener(page).blur()
  // React Aria counts a hover once the pointer has moved on the page.
  await page.mouse.move(1, 1)
  await opener(page).hover()
  await expect(tooltip(page)).toHaveText('Sort and filter Year')
  await page.mouse.move(1, 1)
  await expect(tooltip(page)).toBeHidden()
})

test('given `openerLabel`, an opener inside a popover shows it on focus, on one Tab stop, and opens its focus mode over the panel', async ({
  page,
  browserName,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(ui.Popover, {
          trigger: 'Outer',
          children: [
            h('a', { key: 'before', href: '#' }, 'Before'),
            h(ui.Popover, {
              key: 'inner',
              opener: h('button', null, h(ui.SlidersIcon)),
              label: 'Year',
              openerLabel: 'Sort and filter Year',
              children: h('a', { href: '#a' }, 'Method'),
            }),
            h('a', { key: 'after', href: '#' }, 'After'),
          ],
        }),
      ),
    )
  })
  // WebKit tabs to buttons and links only with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await trigger(page).click()
  await link(page, 'Before').focus()
  await page.keyboard.press(tab)
  await expect(opener(page)).toBeFocused()
  await expect(tooltip(page)).toHaveText('Sort and filter Year')
  await page.keyboard.press(tab)
  await expect(link(page, 'After')).toBeFocused()
  await opener(page).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Year' })).toBeVisible()
  await expect(tooltip(page)).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Year' })).toBeHidden()
  await expect(opener(page)).toBeFocused()
  await expect(page.getByRole('dialog')).toHaveCount(1)
})

test(
  'axe passes on an opener with its tooltip shown, in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await mountOpener(page, 'Sort and filter Year')
    await opener(page).focus()
    await expect(tooltip(page)).toBeVisible()
    await expect(tooltip(page)).not.toHaveAttribute('data-entering')
    await axe(page)
  },
)

test(
  'axe passes on an opener closed and open, in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await mountOpener(page)
    await axe(page)
    await opener(page).click()
    await expect(dialog(page)).toBeVisible()
    await settled(page)
    // As the trigger's open run skips.
    await axe(page, ['region', 'landmark-one-main'])
  },
)

test('before hydration, an opener is collapsed and axe passes in light and dark', async ({
  page,
}) => {
  await unhydratedOpener(page)
  await expect(opener(page)).toHaveAttribute('aria-haspopup', 'dialog')
  await expect(opener(page)).toHaveAttribute('aria-expanded', 'false')
  if (runsAxe(page)) await axe(page)
})
