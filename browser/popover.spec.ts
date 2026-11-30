import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { Popover } from '../src/tools/Popover.js'

type Mount = { label?: string; place?: Record<string, string> }

/** Mounts a Popover holding a paragraph and two links, between two links, in
 *  a box styled `place`. */
const mount = (page: Page, { label, place }: Mount = {}) =>
  page.evaluate(
    ({ label, place }) => {
      const { ui, h, mount } = window.harness
      mount(
        h(
          'main',
          null,
          h('h1', null, 'Popover'),
          h('a', { href: '#' }, 'Before'),
          h(
            'div',
            { style: place },
            h(ui.Popover, {
              trigger: 'About',
              label,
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
    { label, place },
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

const trigger = (page: Page) => page.locator('button.mc-button')
const dialog = (page: Page) => page.getByRole('dialog')
const link = (page: Page, name: string) => page.getByRole('link', { name })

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

test('at 320px wide it stays inside the viewport, at the end edge too', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 480 })
  for (const place of [
    { display: 'flex', justifyContent: 'flex-end' },
    { position: 'fixed', bottom: '4px' },
  ] as Record<string, string>[]) {
    await mount(page, { place })
    await trigger(page).click()
    const box = (await page.locator('.probe').boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(320)
    expect(box.y + box.height).toBeLessThanOrEqual(480)
    await page.keyboard.press('Escape')
  }
})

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

test('axe passes closed and open, in light and dark', async ({ page }) => {
  await mount(page)
  await axe(page)
  await trigger(page).click()
  await expect(dialog(page)).toBeVisible()
  // The open dialog is portalled to the end of the body, outside the page's
  // landmarks, while React Aria makes the page behind it inert.
  await axe(page, ['region'])
})

test('before hydration, axe passes on the collapsed trigger in light and dark', async ({
  page,
}) => {
  await unhydrated(page)
  await expect(trigger(page)).toHaveAttribute('aria-expanded', 'false')
  await axe(page)
})
