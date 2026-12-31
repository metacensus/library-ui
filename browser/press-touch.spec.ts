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

  test('a compact Button keeps its drawn size and its target reaches 44px', async ({
    page,
  }) => {
    await page.goto('/')
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'main',
          { style: { padding: '3rem' } },
          h(ui.Button, { size: 'compact' }, 'Reset'),
        ),
      )
    })
    const button = page.getByRole('button', { name: 'Reset' })
    const [drawn, target, hit] = await button.evaluate((el) => {
      const box = el.getBoundingClientRect()
      const before = getComputedStyle(el, '::before')
      const x = box.left + box.width / 2
      const y = box.top + box.height / 2 - 18
      return [
        box.height,
        Math.min(parseFloat(before.inlineSize), parseFloat(before.blockSize)),
        el.contains(document.elementFromPoint(x, y)),
      ]
    })
    expect(drawn).toBeLessThan(44)
    expect(target).toBeGreaterThanOrEqual(44)
    expect(hit).toBe(true)
  })

  test("a DataTable's expand toggle keeps its drawn size and its target reaches 44px", async ({
    page,
  }) => {
    await page.goto('/')
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      return mount(
        h(ui.DataTable<{ id: string }>, {
          label: 'Waves',
          rows: [{ id: 'one' }, { id: 'two' }],
          columns: [{ key: 'id', header: 'Wave' }],
          rowKey: (row) => row.id,
          detail: () => h('p', null, 'Detail'),
        }),
      )
    })
    const toggle = page.locator('.mc-data-table-toggle').first()
    const [drawn, target, hit] = await toggle.evaluate((el) => {
      const box = el.getBoundingClientRect()
      const before = getComputedStyle(el, '::before')
      const x = box.left + box.width / 2
      const y = box.top + box.height / 2 + 18
      return [
        box.height,
        Math.min(parseFloat(before.inlineSize), parseFloat(before.blockSize)),
        el.contains(document.elementFromPoint(x, y)),
      ]
    })
    expect(drawn).toBeLessThan(44)
    expect(target).toBeGreaterThanOrEqual(44)
    expect(hit).toBe(true)
  })

  // Chromium's slider takes the drag whatever its `touch-action`, so the drag
  // holds the behaviour and the computed `pan-y pinch-zoom` the rule WebKit on
  // iOS reads.
  test('a slider in a strip that scrolls sideways takes pan-y pinch-zoom and a sideways drag, and the strip stays put', async ({
    page,
  }) => {
    await page.goto('/')
    await page.evaluate(() => {
      const { h, mount } = window.harness
      return mount(
        h(
          'div',
          {
            className: 'strip',
            style: { overflowX: 'auto', inlineSize: '20rem' },
          },
          h(
            'div',
            { style: { inlineSize: '60rem', padding: '1rem' } },
            h('input', {
              type: 'range',
              'aria-label': 'Level',
              defaultValue: 0,
              style: { inlineSize: '16rem' },
            }),
          ),
        ),
      )
    })
    const slider = page.getByRole('slider', { name: 'Level' })
    expect(
      await slider.evaluate((el) => getComputedStyle(el).touchAction),
    ).toBe('pan-y pinch-zoom')
    const box = (await slider.boundingBox())!
    const y = box.y + box.height / 2
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: x === undefined ? [] : [{ x, y }],
      })
    await touch('touchStart', box.x + 4)
    for (let step = 1; step <= 8; step++)
      await touch('touchMove', box.x + 4 + (step * (box.width - 8)) / 8)
    await touch('touchEnd')
    await expect.poll(() => slider.inputValue()).not.toBe('0')
    expect(await page.locator('.strip').evaluate((el) => el.scrollLeft)).toBe(0)
  })

  test('a Button lets go of its give as a tap ends, while the browser still holds `:active`', async ({
    page,
  }) => {
    await page.goto('/')
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      return mount(
        h('main', { style: { padding: '2rem' } }, h(ui.Button, null, 'Save')),
      )
    })
    const button = page.getByRole('button', { name: 'Save' })
    const box = (await button.boundingBox())!
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [at],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    const after = await button.evaluate(
      (el) =>
        new Promise<[boolean, string[]]>((resolve) => {
          const held = el.matches(':active')
          const scales: string[] = []
          const read = () => {
            scales.push(getComputedStyle(el).scale)
            if (scales.length < 20) requestAnimationFrame(read)
            else resolve([held, scales])
          }
          read()
        }),
    )
    expect(after[0], 'held `:active`').toBe(true)
    expect(new Set(after[1])).toEqual(new Set(['none']))
  })

  test('a linked Card does not give under a tap, so its give cannot stick while the browser holds `:active`', async ({
    page,
  }) => {
    await page.goto('/')
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'main',
          { style: { padding: '2rem' } },
          h(
            ui.Card,
            { title: 'Wave 4', level: 2, href: '#wave-4' },
            h('p', null, 'Body'),
          ),
        ),
      )
    })
    const card = page.locator('.mc-card-linked')
    const box = (await card.boundingBox())!
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [at],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    const after = await card.evaluate(
      (el) =>
        new Promise<[boolean, string[]]>((resolve) => {
          const held = el.querySelector('.mc-card-link')!.matches(':active')
          const scales: string[] = []
          const read = () => {
            scales.push(getComputedStyle(el).scale)
            if (scales.length < 20) requestAnimationFrame(read)
            else resolve([held, scales])
          }
          read()
        }),
    )
    expect(after[0], 'held `:active`').toBe(true)
    expect(new Set(after[1])).toEqual(new Set(['none']))
  })

  test('a tree item, a ValueControl trigger and a KeyControl trigger each answer a tap with a fill', async ({
    page,
  }) => {
    await page.goto('/')
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'main',
          null,
          h(ui.Tree<{ id: string }>, {
            label: 'Fruit',
            nodes: [{ id: 'Apple' }],
            nodeKey: (n) => n.id,
            nodeLabel: (n) => n.id,
            nodeChildren: () => undefined,
          }),
          h(ui.ValueControl, {
            name: 'Scope',
            value: 'Whole study',
            children: h('p', null, 'Pick a scope.'),
          }),
          h(ui.KeyControl, { state: 'ready' }),
        ),
      )
    })
    for (const control of [
      '.mc-tree-item',
      '.mc-value-control-trigger',
      '.mc-key-control-trigger',
    ]) {
      const el = page.locator(control)
      const rest = await el.evaluate((e) => getComputedStyle(e).backgroundColor)
      const tapped = el.evaluate(
        (e) =>
          new Promise<string>((resolve) =>
            e.addEventListener(
              'click',
              () => resolve(getComputedStyle(e).backgroundColor),
              { once: true },
            ),
          ),
      )
      await el.tap()
      expect(await tapped, control).not.toBe(rest)
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
    }
  })
})
