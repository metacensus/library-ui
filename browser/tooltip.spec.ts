import { expect, test, type Page } from '@playwright/test'
import { createElement } from 'react'
import { Tooltip } from '@metacensus/library-ui'
import { expectFloats } from './rules/floats'
import { expectInstant, landed, slow } from './rules/motion'

const label = 'Open the settings'

/** Mounts a Tooltip round an icon-only link, between two links, in a box
 *  styled `place`, and resolves once React commits it. */
const mount = (page: Page, place?: Record<string, string>) =>
  page.evaluate(
    ({ label, place }) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'main',
          null,
          h('a', { href: '#before' }, 'Before'),
          h(
            'div',
            { style: place },
            h(ui.Tooltip, {
              label,
              children: h('a', { href: '#settings' }, h(ui.SlidersIcon)),
            }),
          ),
          h('a', { href: '#after' }, 'After'),
        ),
      )
    },
    { label, place },
  )

const trigger = (page: Page) => page.locator('a[href="#settings"]')
const tooltip = (page: Page) => page.locator('.mc-tooltip')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('the pointer shows it 400 ms after entering, keeps it while on it, and hides it on leaving', async ({
  page,
}) => {
  await mount(page)
  const shownAfter = page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let entered = NaN
        document
          .querySelector('a[href="#settings"]')!
          .addEventListener('pointerenter', () => {
            entered = performance.now()
          })
        new MutationObserver((_, observer) => {
          if (!document.querySelector('.mc-tooltip')) return
          observer.disconnect()
          resolve(performance.now() - entered)
        }).observe(document.body, { childList: true, subtree: true })
      }),
  )
  // React Aria counts a hover once the pointer has moved on the page.
  await page.mouse.move(1, 1)
  await trigger(page).hover()
  // React Aria's own delay is 1500 ms.
  const ms = await shownAfter
  expect(ms).toBeGreaterThanOrEqual(390)
  expect(ms).toBeLessThan(1500)
  await expect(tooltip(page)).toHaveText(label)
  await tooltip(page).hover()
  // Longer than the 500 ms React Aria waits before it closes.
  await page.waitForTimeout(800)
  await expect(tooltip(page)).toBeVisible()
  await page.mouse.move(1, 1)
  await expect(tooltip(page)).toBeHidden()
})

test('keyboard focus shows it at once, Escape hides it keeping focus, and blur hides it', async ({
  page,
  browserName,
}) => {
  // WebKit tabs to links only with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await mount(page)
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab)
  await expect(trigger(page)).toBeFocused()
  // Sooner than the pointer's 400 ms.
  await expect(tooltip(page)).toHaveText(label, { timeout: 400 })
  await page.keyboard.press('Escape')
  await expect(tooltip(page)).toBeHidden()
  await expect(trigger(page)).toBeFocused()

  await page.keyboard.press(`Shift+${tab}`)
  await page.keyboard.press(tab)
  await expect(tooltip(page)).toBeVisible()
  await page.keyboard.press(tab)
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
  await expect(tooltip(page)).toBeHidden()
})

test('it names the icon-only link by its label, describes it with nothing, and hides its words from assistive technology', async ({
  page,
}) => {
  await mount(page)
  const link = page.getByRole('link', { name: label, exact: true })
  await expect(link).toHaveAccessibleDescription('')
  await link.focus()
  await expect(tooltip(page)).toBeVisible()
  await expect(link).toHaveAccessibleName(label)
  await expect(link).toHaveAccessibleDescription('')
  await expect(tooltip(page)).toHaveAttribute('aria-hidden', 'true')
})

test('a label that is not a string fails to type-check', () => {
  createElement(Tooltip, {
    // @ts-expect-error A tooltip holds words, never a node.
    label: createElement('b', null, 'Settings'),
    children: createElement('a', { href: '#' }),
  })
})

for (const scheme of ['light', 'dark'] as const)
  test(`it floats on the float tokens in ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await mount(page)
    await trigger(page).focus()
    await expectFloats(tooltip(page), scheme)
  })

test('it sits inside the viewport with its trigger at each edge, portalled to the body', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 480 })
  for (const place of <Record<string, string>[]>[
    { top: '0', left: '50%' },
    { bottom: '0', left: '50%' },
    { left: '0', top: '50%' },
    { right: '0', top: '50%' },
  ]) {
    await mount(page, { position: 'fixed', ...place })
    await trigger(page).focus()
    const box = (await tooltip(page).boundingBox())!
    expect(box.x, JSON.stringify(place)).toBeGreaterThanOrEqual(0)
    expect(box.y, JSON.stringify(place)).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(320)
    expect(box.y + box.height).toBeLessThanOrEqual(480)
    await trigger(page).blur()
  }
  // React Aria's overlay container, a child of the body, holds it.
  await trigger(page).focus()
  expect(
    await tooltip(page).evaluate(
      (el) => el.parentElement?.parentElement === document.body,
    ),
  ).toBe(true)
})

test('it is at most 240px wide', async ({ page }) => {
  await mount(page)
  await trigger(page).focus()
  await expect(tooltip(page)).toHaveCSS('max-width', '240px')
})

test('every tooltip leaves the page once its exit ends, after focus moves across several and a press lands on the first', async ({
  page,
  browserName,
}) => {
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const tip = (label: string) =>
      h(ui.Tooltip, {
        key: label,
        label,
        children: h('a', { href: `#${label}` }, h(ui.SlidersIcon)),
      })
    return mount(
      h('main', null, ...['One', 'Two', 'Three', 'Four', 'Five'].map(tip)),
    )
  })
  await page.locator('a[href="#One"]').focus()
  for (let i = 0; i < 4; i++) await page.keyboard.press(tab)
  for (let i = 0; i < 4; i++) await page.keyboard.press(`Shift+${tab}`)
  for (let i = 0; i < 4; i++) await page.keyboard.press(tab)
  await expect(tooltip(page)).toHaveCount(1)
  // The pointer lands on the first of them as focus leaves the last.
  await page.locator('a[href="#One"]').click()
  await page.mouse.move(300, 300)
  await expect(tooltip(page)).toHaveCount(0, { timeout: 3000 })
})

test('a tooltip shown while another is open shows at once without growing, by the pointer and by Tab', async ({
  page,
  browserName,
}) => {
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const tip = (label: string) =>
      h(ui.Tooltip, {
        key: label,
        label,
        children: h('a', { href: `#${label}` }, h(ui.SlidersIcon)),
      })
    return mount(
      h(
        'main',
        { style: { display: 'flex', gap: '8px', padding: '80px' } },
        tip('One'),
        tip('Two'),
      ),
    )
  })
  const shown = page.locator('.mc-tooltip:not([data-exiting])')
  const undo = await slow(page, ':root')
  await page.mouse.move(1, 1)
  await page.locator('a[href="#One"]').hover()
  await expect(shown).toHaveText('One')
  await expect(shown).toHaveAttribute('data-entering')
  await undo()
  await landed(page)
  const handed = await slow(page, ':root')
  await page.locator('a[href="#Two"]').hover()
  await expect(shown).toHaveText('Two')
  await expectInstant(shown)
  await page.locator('a[href="#One"]').focus()
  await expect(shown).toHaveText('One')
  await page.keyboard.press(tab)
  await expect(shown).toHaveText('Two')
  await expectInstant(shown)
  await handed()
})

test('a click on what lies under a tooltip shown by focus reaches it', async ({
  page,
}) => {
  await page.evaluate((label) => {
    const { ui, h, mount } = window.harness
    window.calls = []
    return mount(
      h(
        'main',
        { style: { position: 'relative', paddingBlockStart: '200px' } },
        h('button', {
          'aria-label': 'Remove',
          style: {
            position: 'absolute',
            insetBlockStart: '100px',
            insetInlineStart: '0',
            inlineSize: '300px',
            blockSize: '100px',
          },
          onClick: () => window.calls.push(['remove']),
        }),
        h(ui.Tooltip, {
          label,
          children: h('a', { href: '#settings' }, h(ui.SlidersIcon)),
        }),
      ),
    )
  }, label)
  await trigger(page).focus()
  await expect(tooltip(page)).toBeVisible()
  await expect(tooltip(page)).not.toHaveAttribute('data-entering')
  const box = (await tooltip(page).boundingBox())!
  const remove = (await page
    .getByRole('button', { name: 'Remove' })
    .boundingBox())!
  expect(box.y).toBeLessThan(remove.y + remove.height)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  expect(await page.evaluate(() => window.calls)).toEqual([['remove']])
})

test('a tooltip the pointer shows takes pointer events after a focus that showed none', async ({
  page,
}) => {
  await mount(page)
  // A press on the page makes React Aria's modality the pointer's, so a script's
  // focus shows no tooltip while the browser may still match :focus-visible.
  await page.mouse.click(300, 300)
  await trigger(page).evaluate((el) => (el as HTMLElement).focus())
  await expect(tooltip(page)).toHaveCount(0)
  // Without the browser's match, the old mark is never set and this proves nothing.
  expect(
    await trigger(page).evaluate((el) => el.matches(':focus-visible')),
  ).toBe(true)
  await page.evaluate(() => (document.activeElement as HTMLElement).blur())
  await page.mouse.move(1, 1)
  await trigger(page).hover()
  await expect(tooltip(page)).toBeVisible()
  await expect(tooltip(page)).not.toHaveAttribute('data-shown-by-focus')
  await expect(tooltip(page)).toHaveCSS('pointer-events', 'auto')
})

test('a tooltip the pointer shows while the trigger holds a focus that showed none takes pointer events', async ({
  page,
}) => {
  await mount(page)
  await page.mouse.click(300, 300)
  await trigger(page).evaluate((el) => (el as HTMLElement).focus())
  await expect(tooltip(page)).toHaveCount(0)
  expect(
    await trigger(page).evaluate((el) => el.matches(':focus-visible')),
  ).toBe(true)
  await page.mouse.move(1, 1)
  await trigger(page).hover()
  await expect(tooltip(page)).toBeVisible()
  await expect(trigger(page)).toBeFocused()
  await expect(tooltip(page)).not.toHaveAttribute('data-shown-by-focus')
  await expect(tooltip(page)).toHaveCSS('pointer-events', 'auto')
})

test('a tooltip a script focus shows after a key typed in a text input is marked and lets the pointer through', async ({
  page,
}) => {
  await mount(page)
  await page.evaluate(() =>
    document.body.insertAdjacentHTML('beforeend', '<input id="field" />'),
  )
  await page.locator('#field').click()
  await page.keyboard.type('a')
  await trigger(page).evaluate((el) => (el as HTMLElement).focus())
  await expect(tooltip(page)).toBeVisible()
  await expect(tooltip(page)).toHaveAttribute('data-shown-by-focus', 'true')
  await expect(tooltip(page)).toHaveCSS('pointer-events', 'none')
})

test('a tooltip a script focus shows after a click a script sent, as assistive technology sends one, is marked', async ({
  page,
}) => {
  await mount(page)
  // `click()` carries no pointer, the way a screen reader's activation does;
  // Playwright has no other way to send one.
  await trigger(page).evaluate((el) => (el as HTMLElement).click())
  await trigger(page).evaluate((el) => (el as HTMLElement).focus())
  await expect(tooltip(page)).toBeVisible()
  await expect(tooltip(page)).toHaveAttribute('data-shown-by-focus', 'true')
})

test('a tooltip the pointer shows stays unmarked when a focus lands on the trigger after it', async ({
  page,
}) => {
  await mount(page)
  await page.mouse.move(1, 1)
  await trigger(page).hover()
  await expect(tooltip(page)).toBeVisible()
  await trigger(page).evaluate((el) => (el as HTMLElement).focus())
  await expect(tooltip(page)).toBeVisible()
  await expect(tooltip(page)).not.toHaveAttribute('data-shown-by-focus')
  await expect(tooltip(page)).toHaveCSS('pointer-events', 'auto')
})

test('a tooltip a real Tab shows is marked and lets the pointer through', async ({
  page,
}) => {
  await mount(page)
  await page.locator('a[href="#before"]').focus()
  await page.keyboard.press('Tab')
  await expect(trigger(page)).toBeFocused()
  await expect(tooltip(page)).toBeVisible()
  await expect(tooltip(page)).toHaveAttribute('data-shown-by-focus', 'true')
  await expect(tooltip(page)).toHaveCSS('pointer-events', 'none')
})

test('a child keeps its own description while its Tooltip is open, as a softDisabled IconButton its reason', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(ui.IconButton, {
          icon: h(ui.SlidersIcon),
          label: 'Publish',
          softDisabled: true,
          'aria-describedby': 'why',
        }),
        h('p', { id: 'why' }, 'Keep a version of each field first.'),
      ),
    )
  })
  const button = page.getByRole('button', { name: 'Publish' })
  await button.focus()
  await expect(tooltip(page)).toHaveText('Publish')
  await expect(button).toHaveAccessibleDescription(
    'Keep a version of each field first.',
  )
})

test('a Tip renders its markup while the trigger keeps the plain label as its name', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(ui.Tip, {
          label: 'Pear price',
          shown: h('span', null, 'Pear ', h('s', null, '$3'), ' $2'),
          children: h('button', { type: 'button' }, 'Show'),
        }),
      ),
    )
  })
  const button = page.getByRole('button', { name: 'Pear price' })
  await expect(button).toHaveText('Show')
  await expect(button).toHaveAccessibleName('Pear price')
  await page.mouse.move(1, 1)
  await button.hover()
  await expect(tooltip(page)).toBeVisible()
  await expect(tooltip(page).locator('s')).toHaveText('$3')
  await expect(tooltip(page)).toHaveAttribute('aria-hidden', 'true')
  await expect(button).toHaveAccessibleName('Pear price')
})
