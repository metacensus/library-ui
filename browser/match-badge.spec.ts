import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectSaidInWords } from './rules/words'

const lands = [
  ['exact', undefined, 'Exact', 'positive'],
  ['approximate', undefined, 'Approximate', 'caution'],
  ['page', 2, 'Page 2 only', 'caution'],
  ['missing', undefined, 'Not found', 'problem'],
] as const

const mount = (page: Page, width = '40rem') =>
  page.evaluate(
    ({ lands, width }) => {
      const { ui, h, mount } = window.harness
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'MatchBadge'),
          h(
            'ul',
            {
              style: {
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.5rem',
                width,
                margin: 0,
                padding: 0,
                listStyle: 'none',
              },
            },
            ...lands.map(({ resolution, page: pageNo }) =>
              h(
                'li',
                { key: resolution },
                h(ui.MatchBadge, {
                  resolution,
                  page: pageNo,
                  id: resolution,
                }),
              ),
            ),
          ),
        ),
      )
    },
    {
      lands: lands.map(([resolution, page]) => ({ resolution, page })),
      width,
    },
  )

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('each resolution says its words, in its tone, passing expectSaidInWords', async ({
  page,
}) => {
  await mount(page)
  for (const [resolution, , words, tone] of lands) {
    const chip = page.locator(`#${resolution}`)
    await expectSaidInWords(chip, words)
    await expect(chip).toHaveClass(new RegExp(`mc-status-chip-${tone}\\b`))
    await expect(chip.locator('svg')).toHaveAttribute('aria-hidden', 'true')
  }
})

test('at 375px the page does not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await mount(page, 'auto')
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(scroll).toBeLessThanOrEqual(client)
})

for (const scheme of ['light', 'dark'] as const)
  test(
    `axe finds nothing in ${scheme}`,
    { tag: '@chromium-only' },
    async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await mount(page)
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(violations).toEqual([])
    },
  )
