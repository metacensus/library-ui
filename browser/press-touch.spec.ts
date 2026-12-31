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
