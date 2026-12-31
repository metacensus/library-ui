import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './shared'
import { runsAxe } from './review-desk'
import { expectSaidInWords } from './rules/words'
import {
  expectFadeOnly,
  expectInstant,
  hold,
  landed,
  release,
  stops,
} from './rules/motion'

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
  await mount(page)
})

test('each draws a 24px icon in a 44px square', async ({ page }) => {
  const controls = page.locator('.mc-icon-button')
  await expect(controls).toHaveCount(3)
  for (const control of await controls.all()) {
    const box = (await control.boundingBox())!
    const icon = (await control.locator('svg').boundingBox())!
    expect([box.width, box.height]).toEqual([44, 44])
    expect([icon.width, icon.height]).toEqual([24, 24])
  }
})

test("a busy IconButton keeps its box and its icon's, fading the icon out under a spinner centred on it", async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(ui.IconButton, {
          icon: h(ui.CheckIcon),
          label: 'Mark as checked',
          pressed: false,
          'aria-busy': true,
        }),
        h(ui.IconButton, {
          icon: h(ui.CloseIcon),
          label: 'Dismiss',
          variant: 'text',
          'aria-busy': true,
        }),
      ),
    )
  })
  const controls = page.locator('.mc-icon-button')
  await expect(controls).toHaveCount(2)
  await landed(page)
  for (const control of await controls.all()) {
    const box = (await control.boundingBox())!
    const icon = (await control.locator('svg').boundingBox())!
    expect([box.width, box.height]).toEqual([44, 44])
    expect([icon.width, icon.height]).toEqual([24, 24])
    expect(
      await control.evaluate((el) => {
        const glyph = el.querySelector('.mc-button-glyph')!
        const spinner = getComputedStyle(glyph, '::after')
        return {
          icon: getComputedStyle(glyph.firstElementChild!).opacity,
          spinner: spinner.content,
          centred: spinner.marginLeft === spinner.marginRight,
        }
      }),
    ).toEqual({ icon: '0', spinner: '""', centred: true })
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
    await landed(page)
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

test('a pressed icon blurs in over the rest icon, only fading under reduced motion, and lands at once after a key', async ({
  page,
}) => {
  /** Mounts a Keep toggle, `pressed` as given, its pressed icon a check. */
  const keep = (pressed: boolean) =>
    page.evaluate((pressed) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(ui.IconButton, {
          icon: h(ui.PlusIcon),
          pressedIcon: h(ui.CheckIcon),
          label: 'Keep',
          pressed,
        }),
      )
    }, pressed)
  const button = page.getByRole('button', { name: 'Keep' })
  await stops(page, async () => {
    await keep(false)
    await landed(page)
    await hold(page)
    await keep(true)
    await expectFadeOnly(button)
    await release(page)
    await landed(page)
  })
  await keep(false)
  await landed(page)
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await button.focus()
  await page.keyboard.press('a')
  await keep(true)
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await expectInstant(button)
})
