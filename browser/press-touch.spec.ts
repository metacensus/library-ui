import { expect, test } from '@playwright/test'

test.describe('with a coarse pointer', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'emulates touch')
  test.use({ hasTouch: true, isMobile: true })

  test("a Chip's remove keeps its drawn size and its target reaches 44px", async ({
    page,
  }) => {
    await page.goto('/')
    expect(
      await page.evaluate(() => matchMedia('(pointer: coarse)').matches),
    ).toBe(true)
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      return mount(h(ui.Chip, { id: 'tag', onRemove: () => {} }, 'Survey'))
    })
    const remove = page.locator('.mc-chip-remove')
    const [drawn, target] = await remove.evaluate((el) => {
      const hit = getComputedStyle(el, '::before')
      return [
        el.getBoundingClientRect().height,
        Math.min(parseFloat(hit.inlineSize), parseFloat(hit.blockSize)),
      ]
    })
    expect(drawn).toBeLessThan(44)
    expect(target).toBeGreaterThanOrEqual(44)
  })
})
