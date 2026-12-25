import { expect, test, type Page } from '@playwright/test'
import {
  baseURL,
  expectAccessible,
  screen,
  settled,
  sideways,
} from './review-desk'
import { expectSaidInWords } from './rules/words'

test.use({ baseURL })

const plot = (page: Page) =>
  screen(page, 'evidence').getByRole('group', {
    name: /Odds ratio of each paper/,
  })

test.beforeEach(async ({ page }) => {
  await page.goto('/app/#/topics/t-1/evidence')
  await expect(plot(page)).toBeVisible()
  await settled(page)
})

test('lists every paper’s odds ratio and interval in its table, and says the same in each mark', async ({
  page,
}) => {
  await page.getByText('Show the data as a table').click()
  const rows = page.locator('.mc-chart-table table tbody tr')
  const marks = plot(page).locator('.mc-chart-mark')
  const count = await rows.count()
  expect(count).toBeGreaterThan(0)
  await expect(marks).toHaveCount(count)
  for (let i = 0; i < count; i++) {
    const [paper, ratio, ci] = await rows
      .nth(i)
      .locator('th, td')
      .allInnerTexts()
    await expectSaidInWords(marks.nth(i), [paper!, ratio!, ci!])
  }
  await expectAccessible(page)
})

test('keeps the plot 160px wide at 375px, and the page from scrolling sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const width = await plot(page)
    .locator('svg')
    .evaluate((svg) => (svg as SVGSVGElement).width.baseVal.value)
  expect(width).toBeGreaterThanOrEqual(160)
  expect(await sideways(page)).toBeLessThanOrEqual(0)
})
