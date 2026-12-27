import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { runsAxe } from './review-desk'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { SplitView } from '@metacensus/library-ui'
import { expectRingInside } from './rules/ring'

/** Mounts a SplitView `width` wide and 20rem tall, under `storageKey`, at a
 *  default share of 0.45, each pane holding more lines than it shows. */
const mount = (
  page: Page,
  storageKey = 'split',
  width = '50rem',
  props: { narrow?: 'tabs' | 'stack'; alone?: boolean } = {},
) =>
  page.evaluate(
    ({ storageKey, width, props: { alone, ...props } }) => {
      const { ui, h, mount } = window.harness
      const lines = (name: string) =>
        Array.from({ length: 40 }, (_, i) =>
          h('p', { key: i }, `${name}, line ${i + 1}`),
        )
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Task'),
          h(
            'div',
            { id: 'parent', style: { width, height: '20rem' } },
            h(ui.SplitView, {
              start: lines('Task'),
              end: alone ? null : lines('Paper'),
              startLabel: 'The task',
              endLabel: 'The paper',
              storageKey,
              defaultShare: 0.45,
              ...props,
            }),
          ),
        ),
      )
    },
    { storageKey, width, props },
  )

const divider = (page: Page) =>
  page.getByRole('separator', { name: 'The task' })
const region = (page: Page, name: string) => page.getByRole('region', { name })
const resize = (page: Page, width: string) =>
  page.evaluate((width) => {
    document.getElementById('parent')!.style.width = width
  }, width)

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
})

test('the divider is a vertical separator controlling the start pane, at the default share', async ({
  page,
}) => {
  await mount(page)
  const start = region(page, 'The task')
  await expect(divider(page)).toHaveAttribute('aria-orientation', 'vertical')
  await expect(divider(page)).toHaveAttribute(
    'aria-controls',
    (await start.getAttribute('id'))!,
  )
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '45')
  await expect(divider(page)).toHaveAttribute('aria-valuemin', '30')
  await expect(divider(page)).toHaveAttribute('aria-valuemax', '75')
})

test('arrows move it 2, with Shift 10, Home and End go to the clamp, and Enter to the default', async ({
  page,
}) => {
  await mount(page)
  await divider(page).focus()
  for (const [key, share] of [
    ['ArrowRight', 47],
    ['Shift+ArrowRight', 57],
    ['ArrowLeft', 55],
    ['Shift+ArrowLeft', 45],
    ['Home', 30],
    ['ArrowLeft', 30],
    ['End', 75],
    ['Shift+ArrowRight', 75],
    ['Enter', 45],
  ] as const) {
    await page.keyboard.press(key)
    await expect(divider(page), key).toHaveAttribute(
      'aria-valuenow',
      String(share),
    )
  }
})

test('a drag follows the pointer, stops at 30 and 75, focuses the divider and selects no text', async ({
  page,
}) => {
  await mount(page)
  const box = (await page.locator('.mc-split-panes').boundingBox())!
  const grip = (await divider(page).boundingBox())!
  const y = grip.y + grip.height / 2
  await page.mouse.move(grip.x + grip.width / 2, y)
  await page.mouse.down()
  const stored = () => page.evaluate(() => localStorage.getItem('split'))
  for (const [at, share] of [
    [0.6, 60],
    [0.1, 30],
    [0.95, 75],
    [0.4, 40],
  ] as const) {
    await page.mouse.move(box.x + box.width * at, y, { steps: 5 })
    await expect(divider(page), String(at)).toHaveAttribute(
      'aria-valuenow',
      String(share),
    )
  }
  expect(await stored()).toBeNull()
  await page.mouse.up()
  expect(await stored()).toBe('0.4')
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '40')
  await expect(divider(page)).toBeFocused()
  expect(await page.evaluate(() => String(getSelection()))).toBe('')
  const start = (await region(page, 'The task').boundingBox())!
  expect(Math.abs(start.width + grip.width / 2 - box.width * 0.4)).toBeLessThan(
    2,
  )
})

test('a fast drag stores the share the divider ends on', async ({ page }) => {
  await mount(page)
  const box = (await page.locator('.mc-split-panes').boundingBox())!
  const grip = (await divider(page).boundingBox())!
  const y = grip.y + grip.height / 2
  await page.mouse.move(grip.x + grip.width / 2, y)
  await page.mouse.down()
  await divider(page).evaluate(
    (el, { xs, y }) => {
      const at = (type: string, x: number) =>
        el.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            clientX: x,
            clientY: y,
            pointerId: 1,
            isPrimary: true,
            pointerType: 'mouse',
          }),
        )
      for (const x of xs) at('pointermove', x)
      at('pointerup', xs.at(-1)!)
    },
    { xs: [0.5, 0.55, 0.6, 0.65, 0.7].map((a) => box.x + box.width * a), y },
  )
  await page.mouse.up()
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '70')
  expect(await page.evaluate(() => localStorage.getItem('split'))).toBe('0.7')
})

test('a cancelled drag restores the split from before it and stores nothing', async ({
  page,
}) => {
  await mount(page)
  await divider(page).focus()
  await page.keyboard.press('Shift+ArrowRight')
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '55')
  const box = (await page.locator('.mc-split-panes').boundingBox())!
  const grip = (await divider(page).boundingBox())!
  const y = grip.y + grip.height / 2
  await page.mouse.move(grip.x + grip.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.35, y, { steps: 5 })
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '35')
  await divider(page).dispatchEvent('pointercancel')
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '55')
  await page.mouse.up()
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '55')
  expect(await page.evaluate(() => localStorage.getItem('split'))).toBe('0.55')
})

test('a click without moving steps to the next of 30, the default and 75, wrapping', async ({
  page,
}) => {
  await mount(page)
  for (const share of [75, 30, 45, 75]) {
    await divider(page).click()
    await expect(divider(page)).toHaveAttribute('aria-valuenow', String(share))
  }
})

test('the share is remembered under its key, a new key starts at the default, and a stored value is clamped or ignored', async ({
  page,
}) => {
  await mount(page)
  await divider(page).focus()
  await page.keyboard.press('Shift+ArrowRight')
  await page.reload()
  await mount(page)
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '55')
  await mount(page, 'other')
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '45')
  for (const [stored, share] of [
    ['0.9', 75],
    ['0.1', 30],
    ['0.62', 62],
    ['wide', 45],
    ['', 45],
  ] as const) {
    await page.evaluate((v) => localStorage.setItem('stored', v), stored)
    await page.reload()
    await mount(page, 'stored')
    await expect(divider(page), stored).toHaveAttribute(
      'aria-valuenow',
      String(share),
    )
  }
})

for (const [blocked, block] of [
  [
    'localStorage a throwing getter',
    () => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new Error('blocked')
        },
      })
    },
  ],
  [
    'getItem and setItem throwing',
    () => {
      Storage.prototype.getItem = Storage.prototype.setItem = () => {
        throw new Error('blocked')
      }
    },
  ],
] as const) {
  test(`with ${blocked}, it renders at the default and the divider still works`, async ({
    page,
  }) => {
    await page.evaluate(block)
    await mount(page)
    await expect(divider(page)).toHaveAttribute('aria-valuenow', '45')
    await divider(page).focus()
    await page.keyboard.press('End')
    await expect(divider(page)).toHaveAttribute('aria-valuenow', '75')
    await divider(page).click()
    await expect(divider(page)).toHaveAttribute('aria-valuenow', '30')
  })
}

test('with narrow="stack", below 40rem the panes stack in DOM order with no divider, and widened the share returns', async ({
  page,
}) => {
  await mount(page, 'split', '50rem', { narrow: 'stack' })
  await divider(page).focus()
  await page.keyboard.press('Home')
  await resize(page, '39rem')
  await expect(divider(page)).toBeHidden()
  const start = (await region(page, 'The task').boundingBox())!
  const end = (await region(page, 'The paper').boundingBox())!
  expect(start.y + start.height).toBeLessThanOrEqual(end.y)
  expect(start.x).toBe(end.x)
  expect(start.width).toBe(end.width)
  await resize(page, '40rem')
  await expect(divider(page)).toBeVisible()
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '30')
})

test('below 40rem the panes are Tabs named by their labels, the choice kept, and widened the split returns', async ({
  page,
}) => {
  await mount(page, 'split', '39rem')
  const tabs = page.getByRole('tablist', { name: 'The task and The paper' })
  await expect(tabs.getByRole('tab')).toHaveText(['The task', 'The paper'])
  await expect(divider(page)).toHaveCount(0)
  await page.getByRole('tab', { name: 'The paper' }).click()
  await expect(page.getByRole('tabpanel', { name: 'The paper' })).toContainText(
    'Paper, line 1',
  )
  expect(await page.evaluate(() => localStorage.getItem('split-narrow'))).toBe(
    'end',
  )
  await mount(page, 'split', '39rem')
  await expect(page.getByRole('tab', { name: 'The paper' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await resize(page, '50rem')
  await expect(divider(page)).toBeVisible()
})

test('crossing 40rem keeps each pane in place, so nothing in it remounts', async ({
  page,
}) => {
  const same = (name: string, role: 'region' | 'tabpanel') =>
    page
      .getByRole(role, { name })
      .evaluate(
        (pane) => pane === (window as unknown as { pane: Element }).pane,
      )
  await mount(page, 'split', '50rem')
  await region(page, 'The paper').evaluate((pane) => {
    ;(window as unknown as { pane: Element }).pane = pane
  })
  await resize(page, '39rem')
  await page.getByRole('tab', { name: 'The paper' }).click()
  expect(await same('The paper', 'tabpanel')).toBe(true)
  await resize(page, '50rem')
  await expect(divider(page)).toBeVisible()
  expect(await same('The paper', 'region')).toBe(true)
})

test('with end null the start pane fills it alone, with no divider', async ({
  page,
}) => {
  await mount(page, 'split', '50rem', { alone: true })
  await expect(divider(page)).toHaveCount(0)
  const start = (await region(page, 'The task').boundingBox())!
  const parent = (await page.locator('#parent').boundingBox())!
  expect(start.width).toBeCloseTo(parent.width, 0)
})

test('the divider is a 44px target round a 0.75rem track, its grip 4×24 at the centre', async ({
  page,
}) => {
  await mount(page)
  const box = (await divider(page).boundingBox())!
  expect(box.width).toBeCloseTo(12, 0)
  const y = box.y + box.height / 2
  const centre = box.x + box.width / 2
  for (const x of [centre - 21, centre + 21])
    expect(
      await page.evaluate(
        ([x, y]) =>
          document.elementFromPoint(x!, y!)?.getAttribute('role') ?? null,
        [x, y],
      ),
    ).toBe('separator')
  const grip = (await divider(page).locator('.mc-split-grip').boundingBox())!
  expect([Math.round(grip.width), Math.round(grip.height)]).toEqual([4, 24])
  expect(grip.y + grip.height / 2).toBeCloseTo(y, 0)
})

test('a drag lifts the grip and holds the page’s cursor, and releasing settles it', async ({
  page,
}) => {
  await mount(page)
  const box = (await divider(page).boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(box.x + 60, y)
  await expect(divider(page).locator('.mc-split-grip')).toHaveAttribute(
    'data-lifted',
  )
  await expect(page.locator('html')).toHaveClass(/mc-split-dragging/)
  await page.mouse.up()
  await expect(divider(page).locator('.mc-split-grip')).not.toHaveAttribute(
    'data-lifted',
  )
  await expect(page.locator('html')).not.toHaveClass(/mc-split-dragging/)
})

test('a double-click returns the share to the default', async ({ page }) => {
  await mount(page)
  await divider(page).focus()
  await page.keyboard.press('End')
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '75')
  await divider(page).dblclick()
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '45')
})

for (const width of ['50rem', '30rem']) {
  test(`at ${width}, each pane is a named region that scrolls on its own, by keyboard too, and axe passes in light and dark`, async ({
    page,
  }) => {
    await mount(page, 'split', width, { narrow: 'stack' })
    for (const name of ['The task', 'The paper']) {
      const pane = region(page, name)
      await pane.focus()
      await page.keyboard.press('PageDown')
      await expect
        .poll(() => pane.evaluate((el) => el.scrollTop), name)
        .toBeGreaterThan(0)
    }
    expect(await page.evaluate(() => scrollY)).toBe(0)
    if (runsAxe(page))
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme })
        await page.evaluate(() => {
          document.body.style.background = 'var(--mc-ground)'
          document.body.style.color = 'var(--mc-ink)'
        })
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual(
          [],
        )
      }
  })
}

test('without endLabel the end pane is no region and no Tab stop, so Tab goes from the divider into it', async ({
  page,
  browserName,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Task'),
        h(
          'div',
          { style: { width: '50rem', height: '20rem' } },
          h(ui.SplitView, {
            start: h('p', null, 'Task'),
            end: h(ui.Button, null, 'Inside the end'),
            startLabel: 'The task',
            storageKey: 'no-end-label',
          }),
        ),
      ),
    )
  })
  await expect(page.getByRole('region')).toHaveCount(1)
  await expect(page.locator('.mc-split-pane[tabindex]')).toHaveCount(1)
  await divider(page).focus()
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  await expect(
    page.getByRole('button', { name: 'Inside the end' }),
  ).toBeFocused()
  if (runsAxe(page))
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
})

test('a full-width field and an edge-flush button keep their whole focus ring inside a pane, at a 12px root font', async ({
  page,
}) => {
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '12px'
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(
          'div',
          { style: { width: '50rem', height: '20rem' } },
          h(ui.SplitView, {
            start: [
              h(ui.Field, {
                key: 'f',
                children: [
                  h(ui.Label, { key: 'l' }, 'Name'),
                  h(ui.Input, { key: 'i' }),
                ],
              }),
              h(ui.Button, { key: 'b' }, 'Save'),
            ],
            end: h('p', null, 'Paper'),
            startLabel: 'The task',
            endLabel: 'The paper',
            storageKey: 'ring',
          }),
        ),
      ),
    )
  })
  const start = region(page, 'The task')
  for (const control of [
    start.getByRole('textbox', { name: 'Name' }),
    start.getByRole('button', { name: 'Save' }),
  ])
    await expectRingInside(control, '.mc-split-pane')
})

const CSP = "default-src 'self'; style-src 'self'"
const panes = (page: Page) =>
  page.evaluate(() => {
    const start = document.querySelector('.mc-split-pane')!
    const box = document.querySelector('.mc-split-panes')!
    return [
      start.getBoundingClientRect().width,
      box.getBoundingClientRect().width,
    ] as const
  })

test.describe('under style-src self', () => {
  test.describe('with JS disabled', () => {
    test.use({ javaScriptEnabled: false })

    test('the server’s panes split at the even default', async ({ page }) => {
      await page.route('/split', (route) =>
        route.fulfill({
          contentType: 'text/html',
          headers: { 'content-security-policy': CSP },
          body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Split</title><link rel="stylesheet" href="/harness.css"></head><body>${renderToStaticMarkup(
            h(SplitView, {
              start: 'Task',
              end: 'Paper',
              startLabel: 'The task',
              storageKey: 'split',
              defaultShare: 0.7,
            }),
          )}</body></html>`,
        }),
      )
      await page.setViewportSize({ width: 800, height: 600 })
      await page.goto('/split')
      expect(await page.locator('[style]').count()).toBe(0)
      const [start, box] = await panes(page)
      expect(start).toBeCloseTo(box * 0.5 - 6, 0)
    })
  })

  test('rendered in the browser, the start pane takes its share', async ({
    page,
  }) => {
    await page.route('/', async (route) => {
      const response = await route.fetch()
      await route.fulfill({
        response,
        headers: { ...response.headers(), 'content-security-policy': CSP },
      })
    })
    await page.goto('/')
    await page.evaluate(() => localStorage.clear())
    await mount(page)
    const [start, box] = await panes(page)
    expect(start).toBeCloseTo(box * 0.45 - 6, 0)
  })
})
