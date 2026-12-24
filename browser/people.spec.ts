import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectFloats } from './rules/floats'
import { expectFadeOnly, expectInstant, landed, stops } from './rules/motion'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'People'),
        h(
          ui.ContributorCard,
          {
            name: 'Ada Example',
            href: '#ada',
            role: 'Engineer',
            metacensusTitle: true,
            flavor: 'both',
            level: 2,
          },
          h('p', null, 'A bio with ', h('a', { href: '#more' }, 'a link'), '.'),
        ),
        h('a', { href: '#after' }, 'After'),
        h(
          'p',
          null,
          ui.AUDIENCES.map((audience) =>
            h(ui.AudienceIcon, { audience, key: audience }),
          ),
        ),
      ),
    )
  })
})

const floating = '.mc-contributor-floating'

/** Points at the card. Not `hover()`: the copy floats over the shell as the
 *  pointer arrives, and its hit check would see the shell covered. */
async function point(page: Page) {
  const box = (await page.locator('.mc-contributor-shell').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
}

test('the card floats into body on hover or focus, until both end or Escape', async ({
  page,
}) => {
  const copy = page.locator(floating)
  await expect(copy).toHaveCount(0)

  await point(page)
  await expect(copy).toHaveCount(1)
  expect(await copy.evaluate((el) => el.parentElement === document.body)).toBe(
    true,
  )
  await page.keyboard.press('Escape')
  await expect(copy).toHaveCount(0)

  await page.getByRole('link', { name: 'Ada Example' }).focus()
  await expect(copy).toHaveCount(1)
  // The pointer crossing and leaving does not close a focused card.
  await point(page)
  await page.mouse.move(0, 0)
  await expect(copy).toHaveCount(1)
  // The copy is out of the tab order, and blur closes the card.
  for (const link of await copy.locator('a').all())
    await expect(link).toHaveAttribute('tabindex', '-1')
  await page.getByRole('link', { name: 'After' }).focus()
  await expect(copy).toHaveCount(0)
})

test('the card, floating, and the audience icons pass axe', async ({
  page,
}) => {
  await point(page)
  await expect(page.locator(floating)).toHaveAttribute('aria-hidden', 'true')
  // Read once it has grown in whole.
  await landed(page)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  for (const label of [
    'Engineers',
    'Regulators and guideline groups',
    'Contributors',
  ])
    await expect(page.getByRole('img', { name: label })).toBeVisible()
})

for (const scheme of ['light', 'dark'] as const)
  test(`the floating card floats on the float tokens, lifted, in ${scheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await point(page)
    await expect(page.locator(floating)).toHaveAttribute('data-lifted', '')
    await expect
      .poll(() =>
        page.locator(floating).evaluate((el) => el.getAnimations().length),
      )
      .toBe(0)
    await expectFloats(page.locator(floating), scheme, 'lift')
  })

test('the floating card grows down from its resting footprint and leaves before it unmounts; reduced motion leaves a fade, and a key lands it at once', async ({
  page,
  browserName,
}) => {
  // WebKit moves focus to a link only with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  const copy = page.locator(floating)
  await point(page)
  await expect(copy).toHaveCount(1)
  await expect(copy).toHaveCSS('animation-name', 'mc-contributor-open')
  await page.mouse.move(0, 0)
  await expect(copy).toHaveAttribute('data-exiting', '')
  await expect(copy).toHaveCount(0)
  await stops(page, async () => {
    await point(page)
    await expectFadeOnly(copy)
    await page.mouse.move(0, 0)
    await expect(copy).toHaveCount(0)
  })
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await page.getByRole('link', { name: 'Ada Example' }).focus()
  await page.keyboard.press(`Shift+${tab}`)
  await page.keyboard.press(tab)
  await expect(copy).toHaveCount(1)
  await expectInstant(copy)
})
