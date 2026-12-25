import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { runsAxe } from './review-desk'
import { expectSaidInWords } from './rules/words'

/** Compile-only: IconButton takes no `size`. */
export function typeChecks(ui: typeof window.harness.ui) {
  // @ts-expect-error IconButton has one size
  ui.IconButton({ icon: null, label: 'Close', size: 'compact' })
}

/** Mounts a toggle, a text IconButton and a link, a click on the toggle
 *  mounting them again with it flipped. */
const mount = (page: Page) =>
  page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const render = (pressed: boolean) =>
      mount(
        h(
          'main',
          null,
          h('h1', null, 'IconButton'),
          h(ui.IconButton, {
            icon: h(ui.CheckIcon),
            label: 'Mark as checked',
            pressed,
            onClick: () => render(!pressed),
          }),
          h(ui.IconButton, {
            icon: h(ui.CloseIcon),
            label: 'Dismiss',
            variant: 'text',
          }),
          h(ui.IconButton, {
            icon: h(ui.QuoteIcon),
            label: 'Cite this survey',
            href: '#cite',
          }),
        ),
      )
    return render(false)
  })

const toggle = (page: Page) =>
  page.getByRole('button', { name: 'Mark as checked' })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await mount(page)
})

test('each draws a 24px icon in a 40px square', async ({ page }) => {
  const controls = page.locator('.mc-icon-button')
  await expect(controls).toHaveCount(3)
  for (const control of await controls.all()) {
    const box = (await control.boundingBox())!
    const icon = (await control.locator('svg').boundingBox())!
    expect([box.width, box.height]).toEqual([40, 40])
    expect([icon.width, icon.height]).toEqual([24, 24])
  }
})

test('a press toggles aria-pressed, said in words, and leaves the name', async ({
  page,
}) => {
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
  await toggle(page).click()
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
  await expectSaidInWords(toggle(page), ['Mark as checked', 'pressed'])
  await toggle(page).click()
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(
    page.getByRole('link', { name: 'Cite this survey' }),
  ).toHaveAttribute('href', '#cite')
})

test('axe finds nothing with a tooltip shown, pressed and not, in light and dark', async ({
  page,
}) => {
  for (const pressed of [false, true]) {
    if (pressed) {
      // A key press hides the tooltip, and focus shows it again.
      await page.keyboard.press('Space')
      await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
      await toggle(page).blur()
    }
    await toggle(page).focus()
    await expect(page.locator('.mc-tooltip')).toHaveText('Mark as checked')
    // Axe reads colour mid-fade as low contrast.
    await expect(page.locator('.mc-tooltip')).not.toHaveAttribute(
      'data-entering',
    )
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      if (runsAxe(page))
        expect(
          (await new AxeBuilder({ page }).analyze()).violations,
          `${scheme}, pressed ${pressed}`,
        ).toEqual([])
    }
  }
})
