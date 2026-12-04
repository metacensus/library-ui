import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('an icon beside text is 1.25em, and stays on the line', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'p',
        { id: 'line', style: { fontSize: '20px' } },
        'Done ',
        h(ui.CheckIcon),
      ),
    )
  })
  const icon = page.locator('#line .mc-icon')
  const box = (await icon.boundingBox())!
  expect(box.width).toBeCloseTo(25, 1)
  expect(box.height).toBeCloseTo(25, 1)
  expect(await icon.evaluate((el) => getComputedStyle(el).display)).toBe(
    'inline-block',
  )
})
