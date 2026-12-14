import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h('main', null, h(ui.Notice, { tone: 'info', title: 'Saved' }, 'Body')),
    )
  })
})

test('it pads its sides more than its top and bottom', async ({ page }) => {
  expect(
    await page
      .locator('.mc-notice')
      .evaluate((el) => getComputedStyle(el).padding),
  ).toBe('12px 20px')
})
