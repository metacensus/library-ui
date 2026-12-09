import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Mounts Rail; with `routed`, each section's `linkProps` routes its click to
 *  `window.calls` and keeps the page where it is, as a client router does. */
const mount = (page: Page, count: number, routed = false) =>
  page.evaluate(
    ([count, routed]) => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Rail'),
          h(ui.Rail, {
            sections: Array.from({ length: count as number }, (_, i) => ({
              href: `#section-${i + 1}`,
              label: `Section ${i + 1}`,
              current: i === 1,
              ...(routed && {
                linkProps: {
                  onClick: (event: { preventDefault(): void }) => {
                    event.preventDefault()
                    calls.push([`section-${i + 1}`])
                  },
                  'aria-current': i === 2 ? ('page' as const) : undefined,
                },
              }),
            })),
          }),
        ),
      )
    },
    [count, routed] as const,
  )

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('a plain href is followed and the current section marked', async ({
  page,
}) => {
  await mount(page, 3)
  const nav = page.getByRole('navigation', { name: 'Sections' })
  await expect(nav.getByRole('link')).toHaveCount(3)
  await expect(nav.getByRole('link', { name: 'Section 2' })).toHaveAttribute(
    'aria-current',
    'true',
  )
  await nav.getByRole('link', { name: 'Section 3' }).click()
  await expect(page).toHaveURL(/#section-3$/)
})

test('a section’s linkProps route its click, its own href and current win, and a router’s aria-current shows where the app marks none', async ({
  page,
}) => {
  await mount(page, 3, true)
  const nav = page.getByRole('navigation', { name: 'Sections' })
  await nav.getByRole('link', { name: 'Section 1' }).click()
  expect(await page.evaluate(() => window.calls)).toEqual([['section-1']])
  await expect(page).not.toHaveURL(/#section-1$/)
  await expect(nav.getByRole('link', { name: 'Section 1' })).toHaveAttribute(
    'href',
    '#section-1',
  )
  await expect(nav.getByRole('link', { name: 'Section 2' })).toHaveAttribute(
    'aria-current',
    'true',
  )
  await expect(nav.getByRole('link', { name: 'Section 3' })).toHaveAttribute(
    'aria-current',
    'page',
  )
})

test('at 375px the page does not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  for (const routed of [false, true]) {
    await mount(page, 12, routed)
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      ),
      `routed ${routed}`,
    ).toBe(false)
  }
})

test('axe passes with and without linkProps, in light and dark', async ({
  page,
}) => {
  for (const routed of [false, true]) {
    await mount(page, 3, routed)
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      expect(
        (await new AxeBuilder({ page }).analyze()).violations,
        `routed ${routed}, ${scheme}`,
      ).toEqual([])
    }
  }
})
