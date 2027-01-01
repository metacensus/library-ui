import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './shared'
import { runsAxe } from './review-desk'
import { expectFloats } from './rules/floats'
import { focusByKeyboard } from './rules/ring'

const mount = (page: Page) =>
  page.evaluate(() => {
    const { ui, h, mount } = window.harness
    new Function(ui.displayScript)()
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Display'),
        h(ui.DisplayControls),
        h('a', { href: '#' }, 'Elsewhere'),
      ),
    )
  })

test.beforeEach(async ({ page }) => {
  await page.evaluate(() => localStorage.clear())
})

/** Waits for the fade, which axe would read as low contrast. */
const settle = (page: Page) =>
  page.waitForFunction(() => document.getAnimations().length === 0)

// An open Popover holds the page behind it inert, and `landmark-one-main`,
// `page-has-heading-one` and `region` find no landmark or heading in what is
// left; the closed pages check them.
const openSkip = ['landmark-one-main', 'page-has-heading-one', 'region']

const classes = (page: Page) =>
  page.evaluate(() => Array.from(document.documentElement.classList))

test('the input last used is on <html>: a press marks pointer, a key marks key, and a modifier alone changes nothing', async ({
  page,
}) => {
  await mount(page)
  const input = () =>
    page.evaluate(() => document.documentElement.dataset.mcInput)
  expect(await input()).toBeUndefined()
  await page.getByRole('link', { name: 'Elsewhere' }).click()
  expect(await input()).toBe('pointer')
  await page.keyboard.press('Shift')
  expect(await input()).toBe('pointer')
  await page.keyboard.press('Tab')
  expect(await input()).toBe('key')
  await page.keyboard.press('Meta')
  expect(await input()).toBe('key')
  await page.mouse.down()
  expect(await input()).toBe('pointer')
  await page.mouse.up()
})

test('the surface sits at the bottom-left corner, 2.75rem square, panel closed', async ({
  page,
}) => {
  await mount(page)
  const box = (await page.locator('.mc-display').boundingBox())!
  expect(box.x).toBeLessThan(24)
  expect(page.viewportSize()!.height - (box.y + box.height)).toBeLessThan(24)
  expect(box.width).toBe(44)
  expect(box.height).toBe(44)
  await expect(page.getByRole('group', { name: 'Theme' })).toBeHidden()
})

test('the panel stays inside a 320 px viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await mount(page)
  await page.getByRole('button', { name: 'Display' }).click()
  await page.waitForFunction(() => document.getAnimations().length === 0)
  const box = (await page.locator('.mc-popover').boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(320)
  expect(box.y).toBeGreaterThanOrEqual(0)
})

test('the theme follows the system until chosen, and the choice is kept', async ({
  page,
}) => {
  await mount(page)
  await page.getByRole('button', { name: 'Display' }).click()
  await expect(
    page.getByRole('radio', { name: 'System (light)' }),
  ).toBeChecked()
  expect(await classes(page)).toEqual([])
  await page.getByText('Dark', { exact: true }).click()
  // A pointer's choice lands once its crossfade has captured the page.
  await expect.poll(() => classes(page)).toEqual(['dark'])
  await page.reload()
  await mount(page)
  expect(await classes(page)).toEqual(['dark'])
  await page.getByRole('button', { name: 'Display' }).click()
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked()
  await page.getByText(/^System \(/).click()
  await expect.poll(() => classes(page)).toEqual([])
  expect(await page.evaluate(() => localStorage.getItem('mc-theme'))).toBeNull()
})

test('Theme and Motion are segments, and System names the scheme it follows now', async ({
  page,
}) => {
  await mount(page)
  await page.getByRole('button', { name: 'Display' }).click()
  for (const name of ['Theme', 'Motion'])
    await expect(
      page.getByRole('group', { name }).locator('.mc-segments'),
    ).toBeVisible()
  await expect(
    page.getByRole('group', { name: 'Motion' }).getByRole('radio'),
  ).toHaveCount(2)
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.getByRole('radio', { name: 'System (dark)' })).toBeVisible()
})

test('a theme a pointer picks crossfades through a view transition, and one a key picks lands at once', async ({
  page,
}) => {
  await mount(page)
  await page.evaluate(() => {
    const doc = document as unknown as {
      startViewTransition?: (update: () => void) => { finished: Promise<void> }
    }
    const calls: unknown[][] = (window.calls = [])
    const real = doc.startViewTransition?.bind(document)
    doc.startViewTransition = (update) => {
      calls.push([
        document.documentElement.classList.contains('mc-theme-fading'),
      ])
      return real ? real(update) : (update(), { finished: Promise.resolve() })
    }
  })
  await page.getByRole('button', { name: 'Display' }).click()
  await page.getByText('Dark', { exact: true }).click()
  await expect.poll(() => classes(page)).toEqual(['dark'])
  expect(await page.evaluate(() => window.calls)).toEqual([[true]])
  await page.getByRole('radio', { name: 'Dark' }).focus()
  await page.keyboard.press('ArrowLeft')
  await expect(
    page.getByRole('radio', { name: 'Light', exact: true }),
  ).toBeChecked()
  expect(await page.evaluate(() => window.calls)).toHaveLength(1)
})

test('Reduced motion sets .still, is kept, and can override the OS either way', async ({
  page,
}) => {
  await mount(page)
  await page.getByRole('button', { name: 'Display' }).click()
  await expect(page.getByRole('radio', { name: 'Full' })).toBeChecked()
  await page.getByText('Reduced', { exact: true }).click()
  expect(await classes(page)).toEqual(['still'])
  await page.reload()
  await mount(page)
  expect(await classes(page)).toEqual(['still'])

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await mount(page)
  expect(await classes(page)).toEqual(['still'])
  await page.getByRole('button', { name: 'Display' }).click()
  await expect(page.getByRole('radio', { name: 'Reduced' })).toBeChecked()
  await page.getByText('Full', { exact: true }).click()
  expect(await classes(page)).toEqual(['full'])
  await page.reload()
  await mount(page)
  expect(await classes(page)).toEqual(['full'])
})

test('every control is reachable by Tab and its focus ring shows on both grounds', async ({
  page,
  browserName,
}) => {
  test.skip(browserName === 'webkit', 'Safari tabs to links, not controls')
  await mount(page)
  const button = page.getByRole('button', { name: 'Display' })
  await button.click()
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.evaluate(() => {
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
    })
    await page.getByRole('dialog').focus()
    for (const group of ['Theme', 'Motion']) {
      await page.keyboard.press('Tab')
      const ring = await page.evaluate(() => {
        const el = document.activeElement as HTMLInputElement
        const s = getComputedStyle(el.closest('.mc-segment')!)
        return [
          el.type,
          el.closest('fieldset')!.querySelector('legend')!.textContent,
          s.outlineStyle,
          s.outlineWidth,
        ]
      })
      expect(ring, scheme).toEqual(['radio', group, 'solid', '2px'])
    }
    await settle(page)
    if (runsAxe(page))
      expect(
        (await new AxeBuilder({ page }).disableRules(openSkip).analyze())
          .violations,
      ).toEqual([])
  }
})

const mountRail = (page: Page, corner: boolean) =>
  page.evaluate((corner) => {
    const { ui, h, mount } = window.harness
    new Function(ui.displayScript)()
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Display'),
        h('aside', { style: { width: '18rem' } }, h(ui.DisplayChoices)),
        corner && h(ui.DisplayControls),
      ),
    )
  }, corner)

test('DisplayChoices sits in flow, shown with nothing opened', async ({
  page,
}) => {
  await mountRail(page, false)
  const rail = page.locator('aside')
  await expect(rail.getByRole('group', { name: 'Theme' })).toBeVisible()
  const outer = (await rail.boundingBox())!
  const inner = (await page.locator('.mc-display-choices').boundingBox())!
  expect(inner.x).toBeGreaterThanOrEqual(outer.x)
  expect(inner.y).toBeGreaterThanOrEqual(outer.y)
  expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width)
  expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height)
})

test('a choice made on one surface holds on the other, and across a reload', async ({
  page,
}) => {
  await mountRail(page, true)
  const rail = page.locator('aside')
  const panel = page.locator('.mc-popover')
  await rail.getByText('Dark', { exact: true }).click()
  await expect.poll(() => classes(page)).toEqual(['dark'])
  await page.getByRole('button', { name: 'Display' }).click()
  await expect(panel.getByRole('radio', { name: 'Dark' })).toBeChecked()
  await panel.getByText('Reduced', { exact: true }).click()
  await expect(rail.getByRole('radio', { name: 'Reduced' })).toBeChecked()

  await page.reload()
  await mountRail(page, true)
  expect(await classes(page)).toEqual(['dark', 'still'])
  await expect(rail.getByRole('radio', { name: 'Dark' })).toBeChecked()
  await expect(rail.getByRole('radio', { name: 'Reduced' })).toBeChecked()
  await page.getByRole('button', { name: 'Display' }).click()
  await expect(panel.getByRole('radio', { name: 'Dark' })).toBeChecked()
})

test('the rail works by keyboard, its arrows stay among its own radios, and its ring shows', async ({
  page,
}) => {
  await mountRail(page, true)
  const rail = page.locator('aside')
  const ring = () =>
    page.evaluate(() => {
      const s = getComputedStyle(
        document.activeElement!.closest('.mc-segment')!,
      )
      return [s.outlineStyle, s.outlineWidth]
    })
  await focusByKeyboard(rail.getByRole('radio', { name: /^System/ }))
  expect(await ring()).toEqual(['solid', '2px'])
  for (const [name, theme] of [
    ['Light', ['light']],
    ['Dark', ['dark']],
  ] as const) {
    await page.keyboard.press('ArrowRight')
    await expect(rail.getByRole('radio', { name, exact: true })).toBeFocused()
    await expect(rail.getByRole('radio', { name, exact: true })).toBeChecked()
    expect(await classes(page)).toEqual(theme)
    expect(await ring()).toEqual(['solid', '2px'])
  }
  await rail.getByRole('radio', { name: 'Full' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(rail.getByRole('radio', { name: 'Reduced' })).toBeChecked()
  expect(await ring()).toEqual(['solid', '2px'])
  await page.getByRole('button', { name: 'Display' }).click()
  await expect(page.getByRole('dialog', { name: 'Display' })).toBeVisible()
  const names = await page
    .locator('input[type=radio]')
    .evaluateAll((radios) => radios.map((r) => (r as HTMLInputElement).name))
  expect(new Set(names).size).toBe(4)
})

test(
  'both surfaces pass axe on both grounds',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await mountRail(page, true)
    await page.getByRole('button', { name: 'Display' }).click()
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      await settle(page)
      expect(
        (await new AxeBuilder({ page }).disableRules(openSkip).analyze())
          .violations,
        scheme,
      ).toEqual([])
    }
  },
)

test('the button draws its icon 24px, in the ink, hidden from a reader', async ({
  page,
}) => {
  await mount(page)
  const icon = page.getByRole('button', { name: 'Display' }).locator('.mc-icon')
  const box = (await icon.boundingBox())!
  expect([box.width, box.height]).toEqual([24, 24])
  await expect(icon).toHaveAttribute('aria-hidden', 'true')
  const [stroke, color] = await icon.evaluate((el) => [
    getComputedStyle(el).stroke,
    getComputedStyle(el).color,
  ])
  expect(stroke).toBe(color)
})

for (const scheme of ['light', 'dark'] as const)
  test(`its surface floats on the float tokens in ${scheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await mount(page)
    const button = page.getByRole('button', { name: 'Display' })
    await expectFloats(button, scheme)
    await button.click()
    await expectFloats(page.locator('.mc-popover'), scheme)
  })

test('a pointer that moves after a key restores the kit pace, and a layout shift under a resting pointer does not', async ({
  page,
}) => {
  await mount(page)
  const input = () =>
    page.evaluate(() => document.documentElement.dataset.mcInput)
  const pace = () =>
    page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--mc-pace'),
    )
  await page.mouse.move(40, 40)
  await page.keyboard.press('Tab')
  expect(await input()).toBe('key')
  expect((await pace()).trim()).toBe('0')
  await page.evaluate(async () => {
    const block = document.createElement('div')
    block.style.height = '200px'
    document.body.prepend(block)
    await new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(done)),
    )
    document.dispatchEvent(
      new PointerEvent('pointermove', { clientX: 40, clientY: 40 }),
    )
  })
  expect(await input()).toBe('key')
  expect((await pace()).trim()).toBe('0')
  await page.mouse.move(90, 90)
  expect(await input()).toBeUndefined()
  expect((await pace()).trim()).toBe('1')
  await page.keyboard.press('Tab')
  expect(await input()).toBe('key')
})

test('a key pressed before any pointer move survives the first move, which only records its position', async ({
  page,
}) => {
  await mount(page)
  await page.keyboard.press('Tab')
  await page.evaluate(() =>
    document.dispatchEvent(
      new PointerEvent('pointermove', { clientX: 10, clientY: 10 }),
    ),
  )
  expect(
    await page.evaluate(() => document.documentElement.dataset.mcInput),
  ).toBe('key')
})
