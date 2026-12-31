import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { contrast } from './rules/contrast.js'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    document.getElementById('root')!.innerHTML =
      `<main><p id="probe" style="background:var(--mc-ground);color:var(--mc-ink)">Selected text</p></main>`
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

test('a selection across controls and a table takes the cell’s content and no control’s label', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.evaluate(async () => {
    const { ui, h, mount } = window.harness
    await mount(
      h(
        'main',
        null,
        h('p', { id: 'from' }, 'From'),
        h('div', { className: 'mc-menu-item' }, 'Rename'),
        h('div', { className: 'mc-combobox-option' }, 'Chile'),
        h(ui.Tree<{ id: string }>, {
          label: 'Sections',
          nodes: [{ id: 'Methods' }],
          nodeKey: (n) => n.id,
          nodeLabel: (n) => n.id,
          nodeChildren: () => undefined,
        }),
        h(ui.Nav, { links: [{ href: '#nav', label: 'Reviews' }] }),
        h(ui.Rail, { sections: [{ href: '#rail', label: 'Papers' }] }),
        h('div', { className: 'mc-pager' }, h(ui.Button, null, 'Next')),
        h(
          'table',
          { className: 'mc-table' },
          h('tbody', null, h('tr', null, h('td', null, 'Kenya'))),
        ),
        h('p', { id: 'to' }, 'To'),
      ),
    )
  })
  const from = (await page.locator('#from').boundingBox())!
  const to = (await page.locator('#to').boundingBox())!
  await page.mouse.click(from.x + 1, from.y + from.height / 2)
  await page.keyboard.down('Shift')
  await page.mouse.click(to.x + 1, to.y + to.height / 2)
  await page.keyboard.up('Shift')
  const selected = await page.evaluate(() => getSelection()!.toString())
  expect(selected).toContain('Kenya')
  for (const label of [
    'Rename',
    'Chile',
    'Methods',
    'Reviews',
    'Papers',
    'Next',
  ])
    expect.soft(selected, label).not.toContain(label)
})

test('a figure that changes or lines up is in tabular numerals', async ({
  page,
}) => {
  await page.evaluate(() => {
    document.getElementById('root')!.innerHTML =
      `<main>` +
      `<p class="mc-pager-status">1–25</p>` +
      `<time class="mc-when">3 Dec 2026</time>` +
      `<span class="mc-history-at">11:04</span>` +
      `<p class="mc-compare-count">2 of 12</p>` +
      `<div class="mc-comment-thread"><p class="mc-card-meta">3 comments</p></div>` +
      `<span class="mc-value-control-slot">0.42</span>` +
      `<div class="mc-pdf-toolbar"><form><input class="mc-control" value="3"> of 12</form><output>125%</output><span>3 of 12</span></div>` +
      `</main>`
  })
  for (const figure of [
    '.mc-pager-status',
    '.mc-when',
    '.mc-history-at',
    '.mc-compare-count',
    '.mc-comment-thread .mc-card-meta',
    '.mc-value-control-slot',
    '.mc-pdf-toolbar form',
    '.mc-pdf-toolbar .mc-control',
    '.mc-pdf-toolbar output',
    '.mc-pdf-toolbar span',
  ])
    await expect
      .soft(page.locator(figure), figure)
      .toHaveCSS('font-variant-numeric', 'tabular-nums')
})

test('at 320px a long id widens no host: a Chip, an EntityRef, a Notice and a Prose link in a flex row, a Card’s meta in a grid, a toast, and a DataTable’s cell', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const id = 'record_0f8e2c4a9b7d6e5f3a1c0b9d8e7f6a5b4c3d2e1f'
  await page.evaluate(async (id) => {
    const { ui, h, mount } = window.harness
    const row = (child: ReturnType<typeof h>) =>
      h('div', { className: 'host', style: { display: 'flex' } }, child)
    let toast: ReturnType<typeof ui.useToast> | undefined
    const Toast = () => {
      toast = ui.useToast()
      return null
    }
    await mount(
      h(
        'main',
        null,
        row(h(ui.Chip, { family: 'grey' }, id)),
        row(h(ui.EntityRef, { href: '#', kind: 'Record', children: id })),
        row(h(ui.Notice, { tone: 'info', title: 'Saved' }, id)),
        row(h(ui.Prose, null, h('p', null, h('a', { href: '#' }, id)))),
        h(
          'div',
          { className: 'host', style: { display: 'grid' } },
          h(ui.Card, { title: 'A record', level: 2, meta: id }),
        ),
        row(
          h(ui.DataTable<{ id: string }>, {
            label: 'Records',
            rows: [{ id }],
            columns: [{ key: 'id', header: 'Id' }],
            rowKey: (r: { id: string }) => r.id,
          }),
        ),
        h(ui.ToastProvider, null, h(Toast)),
      ),
    )
    toast!.show({ title: id })
  }, id)
  await expect(page.locator('.mc-toast')).toBeVisible()
  const hosts = page.locator('.host')
  await expect(hosts).toHaveCount(6)
  for (const [host, selector] of [
    [hosts.nth(0), '.mc-chip'],
    [hosts.nth(1), '.mc-entity-ref'],
    [hosts.nth(2), '.mc-notice'],
    [hosts.nth(3), '.mc-prose a'],
    [hosts.nth(4), '.mc-card-meta'],
    [hosts.nth(5), '.mc-data-table-scroll'],
    [page.locator('.mc-toasts'), '.mc-toast'],
  ] as const) {
    const [box, text] = await host.evaluate((host, selector) => {
      const el = host.querySelector(selector)!
      const range = document.createRange()
      range.selectNodeContents(el)
      const [box, words, outer] = [el, range, host].map(
        (it) => it.getBoundingClientRect().right,
      )
      return [box! - outer!, words! - box!]
    }, selector)
    expect.soft(box, `${selector}'s box`).toBeLessThanOrEqual(0.5)
    // A DataTable's id runs on inside its own box, which scrolls.
    if (selector !== '.mc-data-table-scroll')
      expect.soft(text, `${selector}'s text`).toBeLessThanOrEqual(0.5)
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
})
