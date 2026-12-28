import { expect, test } from '@playwright/test'
import { HOVER_DELAY } from '../packages/library-ui/src/input/app/panel.js'

/** What a Preview and a Tooltip each mount round a button, and the selector of
 *  the panel each opens. */
const cases = {
  Preview: '.mc-preview',
  Tooltip: '.mc-tooltip',
} as const

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

for (const [name, panel] of Object.entries(cases))
  test(`a ${name} is closed until the pointer has rested on it for the hover delay, and open after`, async ({
    page,
  }) => {
    await page.evaluate((name) => {
      const { ui, h, mount } = window.harness
      const button = h('button', { type: 'button' }, 'Trigger')
      return mount(
        h(
          'main',
          null,
          name === 'Preview'
            ? h(ui.Preview, {
                details: h('p', null, 'Details'),
                children: button,
              })
            : h(ui.Tooltip, { label: 'Details', children: button }),
        ),
      )
    }, name)
    const watch = await page.evaluateHandle((panel) => {
      let entered: number | undefined
      document
        .querySelector('button')!
        .addEventListener('pointerenter', () => (entered ??= performance.now()))
      const opened = new Promise<number>((resolve) => {
        const observer = new MutationObserver(() => {
          if (entered === undefined || !document.querySelector(panel)) return
          observer.disconnect()
          resolve(performance.now() - entered)
        })
        observer.observe(document.body, { childList: true, subtree: true })
      })
      return { opened }
    }, panel)
    // React Aria counts a hover once the pointer has moved on the page.
    await page.mouse.move(1, 1)
    await page.locator('button').hover()
    const shown = await watch.evaluate(({ opened }) => opened)
    expect(shown).toBeGreaterThanOrEqual(HOVER_DELAY - 10)
    // Well short of React Aria's own 1500 ms.
    expect(shown).toBeLessThan(HOVER_DELAY + 400)
    await expect(page.locator(panel)).toBeVisible()
  })
