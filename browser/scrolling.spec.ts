import { expect, test } from '@playwright/test'
import { sampler } from './origins'

test.use({ baseURL: sampler })

test('strips contain sideways overscroll and panes contain it both ways', async ({
  page,
}) => {
  await page.goto('/feel/scrolling/')
  const style = (selector: string, pseudo?: string) =>
    page
      .locator(`.after ${selector}`)
      .first()
      .evaluate((el, pseudo) => {
        const { overscrollBehaviorX: x, overscrollBehaviorY: y } =
          getComputedStyle(el, pseudo)
        return `${x} ${y}`
      }, pseudo)
  expect(await style('.mc-tab-links')).toBe('contain auto')
  expect(await style('.mc-data-table-scroll')).toBe('contain auto')
  expect(await style('.mc-prose pre')).toBe('contain auto')
  expect(await style('.mc-chart-table', '::details-content')).toBe(
    'contain auto',
  )
  expect(await style('.mc-chat-thread')).toBe('contain contain')
  expect(await style('.mc-combobox-list')).toBe('contain contain')
  expect(await style('.mc-tab-panel')).toBe('contain contain')
  expect(await style('.mc-data-table-filters > [role="dialog"]')).toBe(
    'contain contain',
  )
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
  // No smooth scroll applies, so the jump lands at once.
  expect(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).scrollBehavior,
    ),
  ).toBe('auto')
  await page.getByRole('link', { name: 'Anchors' }).click()
  await expect(page).toHaveURL(/#anchor$/)
  const { heading, bar } = await page.evaluate(() => ({
    heading: document.querySelector('#anchor')!.getBoundingClientRect().top,
    bar: document.querySelector('.mc-section-bar')!.getBoundingClientRect()
      .bottom,
  }))
  expect(heading).toBeGreaterThanOrEqual(bar)
})

test('keyboard focus in the section bar drops the scroll padding', async ({
  page,
  browserName,
}) => {
  await page.goto('/feel/scrolling/')
  const padding = () =>
    page.evaluate(() =>
      parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop),
    )
  expect(await padding()).toBeGreaterThan(0)
  await page.locator('.lede').click()
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  await expect(page.getByRole('link', { name: 'Strips' })).toBeFocused()
  expect(await padding()).toBe(0)
})

test('the Compare progress and a fitted table header stick below the section bar', async ({
  page,
}) => {
  await page.goto('/feel/scrolling/')
  const bar = await page
    .locator('.mc-section-bar')
    .evaluate((el) => el.getBoundingClientRect().height)
  for (const edge of [
    page.locator('.mc-compare-progress'),
    page.locator('.mc-data-table-scroll[data-fits] thead th').first(),
  ]) {
    await edge.evaluate((el) => {
      el.scrollIntoView({ block: 'start' })
      scrollBy(0, 100)
    })
    expect(
      await edge.evaluate((el) => el.getBoundingClientRect().top),
    ).toBeCloseTo(bar, 0)
  }
})

test('a cell focused in the scrolled columns lands clear of the held ones, and a held one leaves the scroll', async ({
  page,
}) => {
  await page.goto('/feel/scrolling/')
  const box = page.locator('.mc-data-table-scroll:not([data-fits])').last()
  await expect(box).toHaveAttribute('data-measured')
  const heads = box.locator('thead th')
  const held = () =>
    box.evaluate(
      (el) =>
        el.querySelector('thead .mc-data-table-lead')!.getBoundingClientRect()
          .right,
    )
  const focused = () =>
    page.evaluate(() => document.activeElement!.getBoundingClientRect().left)
  await heads.last().click()
  // From the last column to the first not held, each lands clear of them.
  for (let n = (await heads.count()) - 3; n > 0; n--) {
    await page.keyboard.press('ArrowLeft')
    expect(await focused()).toBeGreaterThanOrEqual((await held()) - 1)
  }
  const cell = box.locator('tbody tr').first().locator('.mc-data-table-lead')
  await cell.click()
  const end = await box.evaluate((el) => {
    el.scrollLeft = el.scrollWidth
    return el.scrollLeft
  })
  await page.keyboard.press('ArrowDown')
  await expect(cell).not.toBeFocused()
  expect(await box.evaluate((el) => el.scrollLeft)).toBeCloseTo(end, 0)
})
