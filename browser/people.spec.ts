import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectFloats } from './rules/floats'
import { faded } from './rules/fade'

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
          h(
            'p',
            null,
            'A bio with ',
            h('a', { href: '#more' }, 'a link'),
            `. ${'Long enough to be clamped. '.repeat(40)}`,
          ),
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

const panel = '.mc-contributor-panel'

/** Points at the card. */
async function point(page: Page) {
  const box = (await page.locator('.mc-contributor-shell').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
}

for (const reducedMotion of ['no-preference', 'reduce'] as const)
  test.describe(`with ${reducedMotion} motion`, () => {
    test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion }))

    test('the bio opens in a Popover panel on hover or focus, until both end or Escape', async ({
      page,
    }) => {
      const open = page.locator(panel)
      await expect(open).toHaveCount(0)

      await point(page)
      await expect(open).toBeVisible()
      await expect(open).toContainText('A bio with a link.')
      // The panel is the Popover's.
      await expect(open).toHaveClass(/mc-popover-surface/)
      // Outside the shell, its top at the shell's bottom.
      await expect(page.locator(`.mc-contributor-shell ${panel}`)).toHaveCount(
        0,
      )
      const shell = (await page.locator('.mc-contributor-shell').boundingBox())!
      const below = (await open.boundingBox())!
      expect(Math.abs(below.y - (shell.y + shell.height))).toBeLessThanOrEqual(
        1,
      )
      await page.keyboard.press('Escape')
      await expect(open).toHaveCount(0)

      await page.getByRole('link', { name: 'Ada Example' }).focus()
      await expect(open).toBeVisible()
      // The pointer crossing and leaving does not close a focused card.
      await point(page)
      await page.mouse.move(0, 0)
      await expect(open).toBeVisible()
      // The copy is out of the tab order and hidden from assistive tech, and
      // blur closes the panel.
      for (const link of await open.locator('a').all())
        await expect(link).toHaveAttribute('tabindex', '-1')
      await expect(open.locator('[aria-hidden="true"]')).toHaveCount(1)
      await page.getByRole('link', { name: 'After' }).focus()
      await expect(open).toHaveCount(0)
    })

    test('the pointer reaches the panel from the card without closing it, and leaving both closes it', async ({
      page,
    }) => {
      await point(page)
      const open = page.locator(panel)
      await expect(open).toBeVisible()
      await faded(page)
      const box = (await open.boundingBox())!
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
        steps: 5,
      })
      await expect(open).toBeVisible()
      await page.mouse.move(0, 0)
      await expect(open).toHaveCount(0)
    })

    test('the open panel passes axe in light and dark', async ({
      page,
      browserName,
    }) => {
      test.slow(browserName === 'firefox', 'Firefox runs axe twice as slowly')
      await point(page)
      await expect(page.locator(panel)).toBeVisible()
      await faded(page)
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme, reducedMotion })
        await page.evaluate(() => {
          document.body.style.background = 'var(--mc-ground)'
          document.body.style.color = 'var(--mc-ink)'
        })
        await expect(page.locator(panel)).toBeVisible()
        await faded(page)
        const { violations } = await new AxeBuilder({ page }).analyze()
        expect(violations, scheme).toEqual([])
      }
    })

    test(`the panel fades in over 100ms${reducedMotion === 'reduce' ? ' and does not grow' : ', growing from its trigger'}`, async ({
      page,
    }) => {
      await point(page)
      const open = page.locator(panel)
      await expect(open).toBeVisible()
      const [property, duration, from] = await open.evaluate((el) => {
        const s = getComputedStyle(el)
        return [
          s.transitionProperty,
          s.transitionDuration,
          s.getPropertyValue('--mc-popover-from').trim(),
        ]
      })
      expect([property, duration, from]).toEqual([
        'opacity, scale',
        '0.1s',
        reducedMotion === 'reduce' ? '1' : '0.97',
      ])
    })
  })

for (const edge of ['top', 'right', 'bottom', 'left'] as const)
  test(`the open panel stays inside the viewport at the ${edge} edge`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 640, height: 480 })
    await page.addStyleTag({
      content: `.mc-contributor-shell { position: fixed; ${edge}: 0; ${edge === 'top' || edge === 'bottom' ? 'left: 160px' : 'top: 140px'} }`,
    })
    await point(page)
    const open = page.locator(panel)
    await expect(open).toBeVisible()
    await faded(page)
    const box = (await open.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(-0.5)
    expect(box.y).toBeGreaterThanOrEqual(-0.5)
    expect(box.x + box.width).toBeLessThanOrEqual(640.5)
    expect(box.y + box.height).toBeLessThanOrEqual(480.5)
  })

test('a bio that fits the card opens no panel', async ({ page }) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(
          ui.ContributorCard,
          { name: 'Bo', level: 2 },
          h('p', null, 'A short bio.'),
        ),
      ),
    )
  })
  await point(page)
  await expect(page.locator('.mc-contributor-shell')).toBeVisible()
  await page.waitForTimeout(500)
  await expect(page.locator(panel)).toHaveCount(0)
})

test('a card with no bio opens no panel', async ({ page }) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h('main', null, h(ui.ContributorCard, { name: 'Bo', level: 2 })),
    )
  })
  await point(page)
  await expect(page.locator(panel)).toHaveCount(0)
})

test('the panel is the card width and covers no card in another column', async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 600 })
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const bio = h('p', null, `${'Long enough to be clamped. '.repeat(40)}`)
    return mount(
      h(
        'main',
        null,
        // Indented past React Aria's 12px viewport-edge padding for popovers.
        h(
          'div',
          { style: { display: 'flex', gap: '1rem', paddingLeft: 40 } },
          h(ui.ContributorCard, { name: 'Ada', level: 2 }, bio),
          h(ui.ContributorCard, { name: 'Bo', level: 2 }, bio),
        ),
      ),
    )
  })
  const shells = page.locator('.mc-contributor-shell')
  const first = (await shells.nth(0).boundingBox())!
  const second = (await shells.nth(1).boundingBox())!
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2)
  const open = page.locator(panel)
  await expect(open).toBeVisible()
  await faded(page)
  const box = (await open.boundingBox())!
  expect(Math.abs(box.width - first.width)).toBeLessThanOrEqual(1)
  expect(box.x + box.width).toBeLessThanOrEqual(first.x + first.width + 1)
  expect(box.x + box.width).toBeLessThanOrEqual(second.x)
})

test('at 375px the open panel is inside the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 })
  await point(page)
  const open = page.locator(panel)
  await expect(open).toBeVisible()
  await faded(page)
  const box = (await open.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(-0.5)
  expect(box.x + box.width).toBeLessThanOrEqual(375.5)
})

test('the panel copy of a focused bio link shows its focus', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'a link', exact: true }).first().focus()
  const open = page.locator(panel)
  await expect(open).toBeVisible()
  const marked = open.locator('a[data-focus]')
  await expect(marked).toHaveCount(1)
  await expect(marked).toHaveText('a link')
  expect(
    await marked.evaluate((a) => parseFloat(getComputedStyle(a).outlineWidth)),
  ).toBeGreaterThan(0)
  await page.getByRole('link', { name: 'After' }).focus()
  await expect(open.locator('a[data-focus]')).toHaveCount(0)
})

test('a pointer-focused bio link leaves the panel copy unmarked', async ({
  page,
  browserName,
}) => {
  test.skip(browserName === 'webkit', 'WebKit does not focus a link on click')
  await page.getByRole('link', { name: 'a link', exact: true }).first().click()
  await expect(
    page.getByRole('link', { name: 'a link', exact: true }).first(),
  ).toBeFocused()
  await expect(page.locator(panel)).toBeVisible()
  await expect(page.locator(`${panel} a[data-focus]`)).toHaveCount(0)
})

test('a link past the clamp shows its focus in the panel copy and leaves the card unscrolled', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(
          ui.ContributorCard,
          { name: 'Bo', level: 2 },
          h(
            'p',
            null,
            `${'Long enough to be clamped. '.repeat(40)}`,
            h('a', { href: '#late' }, 'late link'),
          ),
        ),
      ),
    )
  })
  await page.getByRole('link', { name: 'late link' }).focus()
  const open = page.locator(panel)
  await expect(open).toBeVisible()
  const marked = open.locator('a[data-focus]')
  await expect(marked).toHaveText('late link')
  expect(
    await marked.evaluate((a) => parseFloat(getComputedStyle(a).outlineWidth)),
  ).toBeGreaterThan(0)
  const scrolls = await page.evaluate(() =>
    [
      '.mc-contributor',
      '.mc-contributor .mc-contributor-bio',
      '.mc-contributor .mc-contributor-bio > p',
    ].map((q) => document.querySelector(q)!.scrollTop),
  )
  expect(scrolls).toEqual([0, 0, 0])
})

for (const scheme of ['light', 'dark'] as const)
  test(`the open panel floats on the float tokens in ${scheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await point(page)
    await expectFloats(page.locator(panel), scheme)
  })

test('the audience icons are named', async ({ page }) => {
  for (const label of [
    'Engineers',
    'Regulators and guideline groups',
    'Contributors',
  ])
    await expect(page.getByRole('img', { name: label })).toBeVisible()
})
