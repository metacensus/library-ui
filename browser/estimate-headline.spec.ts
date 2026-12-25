import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const FINAL = 'RR 2.58 (1.98–3.36)'
const SAID = 'RR 2.58, interval 1.98 to 3.36'

/** An EstimateHeadline, `below` the fold or in view, and a bare second one. */
const mount = async (
  page: Page,
  below = true,
  still?: 'stored',
  script = true,
) => {
  await page.goto('/')
  await page.evaluate(
    ([below, still, script]) => {
      const { ui, h, mount } = window.harness
      if (still) localStorage.setItem('mc-motion', 'still')
      if (script) new Function(ui.displayScript)()
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Estimate'),
          below && h('div', { style: { height: '200vh' } }),
          h(ui.EstimateHeadline, {
            measure: 'RR',
            estimate: 2.58,
            low: 1.98,
            high: 3.36,
          }),
          h(ui.EstimateHeadline, {
            size: 'small',
            as: 'h2',
            measure: 'OR',
            estimate: 0.74,
            low: 0.61,
            high: 0.9,
          }),
        ),
      )
    },
    [below, still, script] as const,
  )
}

const first = (page: Page) => page.locator('.mc-estimate').first()
/** What the figures show now. */
const shown = (page: Page) =>
  first(page).locator('.mc-estimate-figures > :last-child').textContent()

/** Records every text the figures show, from now on. */
const record = (page: Page) =>
  page.evaluate(() => {
    const seen = new Set<string>()
    const target = document.querySelector('.mc-estimate-figures')!
    const take = () => seen.add(target.lastElementChild!.textContent!)
    take()
    new MutationObserver(take).observe(target, {
      subtree: true,
      childList: true,
      characterData: true,
    })
    ;(window as unknown as { seen: Set<string> }).seen = seen
  })
const seen = (page: Page) =>
  page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen])

test('it is named by the final value in words, and the figures are hidden', async ({
  page,
}) => {
  await mount(page, false)
  await expect(first(page)).toHaveText(new RegExp(SAID))
  await expect(page.getByText(SAID)).toHaveCount(1)
  await expect(first(page).locator('[aria-hidden="true"]')).toHaveCount(1)
  await expect(
    page.getByRole('heading', {
      level: 2,
      name: 'OR 0.74, interval 0.61 to 0.90',
    }),
  ).toBeVisible()
})

test('the sizes are 64px and 32px, in tabular figures', async ({ page }) => {
  await mount(page, false)
  const look = (i: number) =>
    page
      .locator('.mc-estimate')
      .nth(i)
      .evaluate((el) => {
        const style = getComputedStyle(el)
        return [style.fontSize, style.fontVariantNumeric]
      })
  expect(await look(0)).toEqual(['64px', 'tabular-nums'])
  expect(await look(1)).toEqual(['32px', 'tabular-nums'])
})

test('below the fold it waits, then counts up once to the final value, shifting nothing', async ({
  page,
}) => {
  await mount(page)
  await expect.poll(() => shown(page)).toBe('RR 0.00 (0.00–0.00)')
  const figures = first(page).locator('.mc-estimate-figures')
  const steady = first(page).locator('.mc-estimate-steady')
  const width = (await steady.boundingBox())!.width
  expect((await figures.boundingBox())!.width).toBe(width)
  await first(page).scrollIntoViewIfNeeded()
  await record(page)
  await expect.poll(() => shown(page)).toBe(FINAL)
  const after = await seen(page)
  expect(after.length).toBeGreaterThan(2)
  expect((await figures.boundingBox())!.width).toBe(width)
  expect(await first(page).locator('.mc-estimate-steady').textContent()).toBe(
    FINAL,
  )

  // Once: scrolling away and back does not count again.
  await page.evaluate(() => window.scrollTo(0, 0))
  await first(page).scrollIntoViewIfNeeded()
  await page.waitForTimeout(200)
  expect(await shown(page)).toBe(FINAL)
})

for (const [name, still, reducedMotion] of [
  ['stored', 'stored', 'no-preference'],
  ['the OS', undefined, 'reduce'],
] as const)
  test(`stopped by ${name}, it shows the final value and never counts`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion })
    await mount(page, true, still)
    expect(await shown(page)).toBe(FINAL)
    await record(page)
    await first(page).scrollIntoViewIfNeeded()
    await page.waitForTimeout(1200)
    expect(await seen(page)).toEqual([FINAL])
  })

test('the OS reduced motion holds the count still without displayScript', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mount(page, true, undefined, false)
  expect(await shown(page)).toBe(FINAL)
  await record(page)
  await first(page).scrollIntoViewIfNeeded()
  await page.waitForTimeout(1200)
  expect(await seen(page)).toEqual([FINAL])
})

test('a level is named only when given', async ({ page }) => {
  await mount(page, false)
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(ui.EstimateHeadline, {
        measure: 'RR',
        estimate: 2.58,
        low: 1.98,
        high: 3.36,
        level: 90,
      }),
    )
  })
  await expect(page.getByText('RR 2.58, 90% CI 1.98 to 3.36')).toHaveCount(1)
})

test('a negative bound reads with "to"', async ({ page }) => {
  await mount(page, false)
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(ui.EstimateHeadline, {
        measure: 'MD',
        estimate: -0.6,
        low: -1,
        high: -0.2,
      }),
    )
  })
  await expect.poll(() => shown(page)).toBe('MD -0.60 (-1.00 to -0.20)')
})

test('printed, it shows the final value and hides the counting figures', async ({
  page,
}) => {
  await mount(page)
  await page.emulateMedia({ media: 'print' })
  await expect(first(page).locator('.mc-estimate-steady')).toBeVisible()
  await expect(first(page).locator('.mc-estimate-steady + *')).toBeHidden()
})

test('figures above the view at hydration show their final value', async ({
  page,
}) => {
  await mount(page, false)
  await page.evaluate(async () => {
    const { ui, h, mount } = window.harness
    const spacer = h('div', { key: 'spacer', style: { height: '300vh' } })
    const props = { measure: 'RR', estimate: 2.58, low: 1.98, high: 3.36 }
    await mount(h('main', null, spacer))
    window.scrollTo(0, document.body.scrollHeight)
    await mount(
      h('main', null, h(ui.EstimateHeadline, { ...props, key: 'e' }), spacer),
    )
    window.scrollTo(0, document.body.scrollHeight)
  })
  await page.waitForTimeout(300)
  expect(await shown(page)).toBe(FINAL)
})

test('figures in view at hydration never show a zero value', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const seen = new Set<string>()
    ;(window as unknown as { seen: Set<string> }).seen = seen
    new MutationObserver(() => {
      const figures = document.querySelector('.mc-estimate-figures')
      if (figures) seen.add(figures.lastElementChild!.textContent!)
    }).observe(document, {
      subtree: true,
      childList: true,
      characterData: true,
    })
  })
  await mount(page, false)
  await page.waitForTimeout(1200)
  expect(await seen(page)).toEqual([FINAL])
})

for (const colorScheme of ['light', 'dark'] as const)
  test(
    `axe finds nothing in ${colorScheme}`,
    { tag: '@chromium-only' },
    async ({ page }) => {
      await mount(page, false)
      await page.emulateMedia({ colorScheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
            .analyze()
        ).violations,
      ).toEqual([])
    },
  )
