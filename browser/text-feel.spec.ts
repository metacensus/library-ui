import { expect, test } from '@playwright/test'
import { contrast } from './rules/contrast.js'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    document.getElementById('root')!.innerHTML =
      `<main><p id="probe" style="background:var(--mc-ground);color:var(--mc-ink)">Selected text</p>` +
      `<table class="mc-table"><tbody><tr><td>1111</td></tr></tbody></table>` +
      `<button class="mc-button" type="button">Press</button></main>`
  })
})

for (const scheme of ['light', 'dark'] as const) {
  test(`selected text keeps its contrast in ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    const [ink, over] = await page.locator('#probe').evaluate((el) => {
      const context = document.createElement('canvas').getContext('2d', {
        willReadFrequently: true,
      })!
      const pixel = (draw: (c: CanvasRenderingContext2D) => void) => {
        context.clearRect(0, 0, 1, 1)
        draw(context)
        return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)]
      }
      const style = getComputedStyle(el)
      const tint = (() => {
        const probe = document.createElement('span')
        probe.style.background = 'var(--mc-selection)'
        el.append(probe)
        const value = getComputedStyle(probe).backgroundColor
        probe.remove()
        return value
      })()
      return [
        pixel((c) => {
          c.fillStyle = style.color
          c.fillRect(0, 0, 1, 1)
        }),
        pixel((c) => {
          c.fillStyle = style.backgroundColor
          c.fillRect(0, 0, 1, 1)
          c.fillStyle = tint
          c.fillRect(0, 0, 1, 1)
        }),
      ]
    })
    expect(
      contrast(
        ink as [number, number, number],
        over as [number, number, number],
      ),
    ).toBeGreaterThanOrEqual(4.5)
  })
}

test('table figures are tabular and a button label is not selectable', async ({
  page,
}) => {
  await expect(page.locator('.mc-table td')).toHaveCSS(
    'font-variant-numeric',
    'tabular-nums',
  )
  await expect(page.locator('.mc-button')).toHaveCSS('user-select', 'none')
})

test('a wide table at 375px scrolls in its box and its cells keep their width', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.evaluate(() => {
    const row = Array.from(
      { length: 8 },
      (_, i) => `<td>Column ${i + 1} holds a sentence of words</td>`,
    ).join('')
    document.getElementById('root')!.innerHTML =
      `<main><div class="mc-data-table-scroll" style="overflow-x:auto"><table class="mc-table"><tbody><tr>${row}</tr></tbody></table></div></main>`
  })
  const scroll = page.locator('.mc-data-table-scroll')
  expect(await scroll.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
    true,
  )
  expect(
    await page
      .locator('.mc-table td')
      .first()
      .evaluate((el) => el.getBoundingClientRect().width),
  ).toBeGreaterThan(40)
})
