import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { contrast } from './rules/contrast.js'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    document.getElementById('root')!.innerHTML =
      `<main><p id="probe" style="background:var(--mc-ground);color:var(--mc-ink)">Selected text</p>` +
      `<p class="mc-pager-status">1–25</p>` +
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

test('the pager status is in tabular figures and a button label is not selectable', async ({
  page,
}) => {
  await expect(page.locator('.mc-pager-status')).toHaveCSS(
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

test('root font smoothing is the platform’s', async ({ page }) => {
  expect(
    await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement)
      return [
        style.getPropertyValue('-webkit-font-smoothing') || 'auto',
        style.getPropertyValue('-moz-osx-font-smoothing') || 'auto',
      ]
    }),
  ).toEqual(['auto', 'auto'])
  expect(
    readFileSync(
      new URL('../packages/library-ui/src/css/styles.css', import.meta.url),
      'utf8',
    ),
  ).not.toMatch(/font-smoothing/)
})

test('at 320px a long id stays inside a Chip and an EntityRef in a flex row, and a Card’s meta in a grid', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const id = 'record_0f8e2c4a9b7d6e5f3a1c0b9d8e7f6a5b4c3d2e1f'
  await page.evaluate(async (id) => {
    const { ui, h, mount } = window.harness
    const row = (child: ReturnType<typeof h>) =>
      h('div', { className: 'host', style: { display: 'flex' } }, child)
    await mount(
      h(
        'main',
        null,
        row(h(ui.Chip, { family: 'grey' }, id)),
        row(h(ui.EntityRef, { href: '#', kind: 'Record', children: id })),
        h(
          'div',
          { className: 'host', style: { display: 'grid' } },
          h(ui.Card, { title: 'A record', level: 2, meta: id }),
        ),
      ),
    )
  }, id)
  const hosts = page.locator('.host')
  await expect(hosts).toHaveCount(3)
  for (const [i, selector] of [
    '.mc-chip',
    '.mc-entity-ref',
    '.mc-card-meta',
  ].entries()) {
    const [box, text, outer] = await hosts.nth(i).evaluate((host, selector) => {
      const el = host.querySelector(selector)!
      const range = document.createRange()
      range.selectNodeContents(el)
      return [el, range, host].map((it) => it.getBoundingClientRect().right)
    }, selector)
    expect.soft(box, `${selector}'s box`).toBeLessThanOrEqual(outer! + 0.5)
    expect.soft(text, `${selector}'s text`).toBeLessThanOrEqual(box! + 0.5)
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
})
