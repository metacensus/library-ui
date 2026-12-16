import { expect, test, type Page } from '@playwright/test'
import { createElement } from 'react'
import { Tooltip } from '@metacensus/library-ui'
import { expectFloats } from './rules/floats'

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

/** Shows the tooltip with its entrance delayed, which holds `data-entering`
 *  (React Aria drops it at once for a paused animation), and reads the
 *  keyframes it runs. */
const entrance = async (page: Page) => {
  await page.addStyleTag({
    content: '.mc-tooltip { animation-delay: 30s !important }',
  })
  await mount(page)
  await trigger(page).focus()
  await expect(tooltip(page)).toHaveAttribute('data-entering')
  return tooltip(page).evaluate((el) => {
    const animation = el.getAnimations()[0]!
    const effect = animation.effect as KeyframeEffect
    return {
      ms: effect.getTiming().duration,
      keyframes: effect.getKeyframes().map((k) => ({
        opacity: k.opacity,
        transform: k.transform,
      })),
    }
  })
}

test('it rises 4px over 120 ms as it fades in', async ({ page }) => {
  const { ms, keyframes } = await entrance(page)
  expect(ms).toBe(120)
  expect(keyframes[0]).toEqual({
    opacity: '0',
    transform: 'translateY(4px)',
  })
  expect(keyframes[1]?.transform).toBe('none')
})

test('it only fades under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const { ms, keyframes } = await entrance(page)
  expect(ms).toBe(120)
  expect(keyframes[0]?.opacity).toBe('0')
  expect(keyframes.map((k) => k.transform)).not.toContain('translateY(4px)')
})

test('it only fades under the still class', async ({ page }) => {
  await page.evaluate(() => document.documentElement.classList.add('still'))
  const { keyframes } = await entrance(page)
  expect(keyframes[0]?.opacity).toBe('0')
  expect(keyframes.map((k) => k.transform)).not.toContain('translateY(4px)')
})
