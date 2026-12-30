import { expect, test } from '@playwright/test'
import { sampler } from './origins'

test.use({ baseURL: sampler })

test('strips contain sideways overscroll and panes contain it both ways', async ({
  page,
}) => {
  await page.goto('/feel/scrolling/')
  const style = (selector: string) =>
    page
      .locator(`.after ${selector}`)
      .first()
      .evaluate((el) => {
        const { overscrollBehaviorX: x, overscrollBehaviorY: y } =
          getComputedStyle(el)
        return `${x} ${y}`
      })
  expect(await style('.mc-tab-links')).toBe('contain auto')
  expect(await style('.mc-data-table-scroll')).toBe('contain auto')
  expect(await style('.mc-prose pre')).toBe('contain auto')
  expect(await style('.mc-chat-thread')).toBe('contain contain')
  expect(await style('.mc-combobox-list')).toBe('contain contain')
})

test('a modal dialog freezes the page and releases it, in place, on close', async ({
  page,
}) => {
  await page.goto('/feel/scrolling/')
  await page.locator('#dialog').scrollIntoViewIfNeeded()
  const top = await page.evaluate(() => scrollY)
  const overflow = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).overflowY)
  await page.getByRole('button', { name: 'Open (after)' }).click()
  expect(await overflow()).toBe('hidden')
  await page.keyboard.press('Escape')
  expect(await overflow()).not.toBe('hidden')
  expect(await page.evaluate(() => scrollY)).toBe(top)
})

test('a jump to a section lands below the section bar', async ({ page }) => {
  await page.goto('/feel/scrolling/')
  await page.getByRole('link', { name: 'Anchors' }).click()
  // The jump may glide, so measure once the page has stopped moving.
  let last = -1
  await expect
    .poll(
      async () => {
        const y = await page.evaluate(() => scrollY)
        const still = y > 0 && y === last
        last = y
        return still
      },
      { timeout: 5000, intervals: [250] },
    )
    .toBe(true)
  const { heading, bar } = await page.evaluate(() => ({
    heading: document.querySelector('#anchor')!.getBoundingClientRect().top,
    bar: document.querySelector('.mc-section-bar')!.getBoundingClientRect()
      .bottom,
  }))
  expect(heading).toBeGreaterThanOrEqual(bar)
})
