import { expect, test, type Page } from '@playwright/test'
import {
  expectFadeOnly,
  expectInstant,
  expectOrigin,
  stops,
} from './rules/motion'

/** Mounts a Popover, a Menu, a Combobox, two tooltipped icon links and the
 *  Display float, after the display script, as a consumer's page runs it. */
const mount = (page: Page) =>
  page.evaluate(() => {
    const { ui, h, mount } = window.harness
    new Function(ui.displayScript)()
    const tip = (label: string, href: string) =>
      h(ui.Tooltip, {
        key: href,
        label,
        children: h('a', { href }, h(ui.SlidersIcon)),
      })
    return mount(
      h(
        'main',
        { style: { padding: '6rem' } },
        h('h1', null, 'Grow'),
        h(ui.Popover, {
          trigger: 'About',
          children: h('p', null, 'Counted each year.'),
        }),
        h(ui.Menu, {
          trigger: 'Actions',
          items: [
            { id: 'rename', label: 'Rename' },
            { id: 'archive', label: 'Archive' },
          ],
        }),
        h(ui.Combobox<{ id: string }>, {
          'aria-label': 'Topic',
          openOn: 'focus',
          items: [{ id: 'Dosing' }, { id: 'Warfarin' }],
          itemKey: (t) => t.id,
          itemLabel: (t) => t.id,
        }),
        h('p', null, tip('Settings', '#settings'), tip('Filters', '#filters')),
        h(ui.DisplayControls),
      ),
    )
  })

/** Holds each panel that starts to grow at its first frame, so its start can
 *  be read; `release` lets it run on. */
const hold = (page: Page) =>
  page.evaluate(() => {
    new MutationObserver(() => {
      for (const el of document.querySelectorAll('.mc-grow[data-entering]'))
        for (const animation of el.getAnimations()) animation.pause()
    }).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-entering'],
    })
  })

const release = (page: Page) =>
  page.evaluate(() =>
    document.getAnimations().forEach((animation) => animation.play()),
  )

const growing = (page: Page) => page.locator('.mc-grow[data-entering]')

const opens = {
  Popover: (page: Page) => page.getByRole('button', { name: 'About' }).click(),
  Menu: (page: Page) => page.getByRole('button', { name: 'Actions' }).click(),
  Combobox: (page: Page) =>
    page.getByRole('combobox', { name: 'Topic' }).click(),
  // React Aria counts a hover once the pointer has moved on the page.
  Tooltip: async (page: Page) => {
    await page.mouse.move(1, 1)
    await page.locator('a[href="#settings"]').hover()
  },
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await mount(page)
})

for (const [name, open] of Object.entries(opens))
  test(`a ${name} grows from its anchor point, from 0.95 and transparent, over the enter duration`, async ({
    page,
  }) => {
    await hold(page)
    await open(page)
    await expect(growing(page)).toHaveCount(1)
    await expectOrigin(growing(page))
    const start = await growing(page).evaluate((el) => {
      const [animation] = el.getAnimations() as CSSAnimation[]
      const style = getComputedStyle(el)
      return {
        name: animation!.animationName,
        duration: animation!.effect!.getComputedTiming().duration,
        easing: style.animationTimingFunction,
        scale: style.scale,
        opacity: style.opacity,
      }
    })
    expect(start).toEqual({
      name: 'mc-grow-in',
      duration: 200,
      easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
      scale: '0.95',
      opacity: '0',
    })
    await release(page)
  })

test('under both stops a Popover only fades in', async ({ page }) => {
  await hold(page)
  await stops(page, async () => {
    await opens.Popover(page)
    await expect(growing(page)).toHaveCount(1)
    await expectFadeOnly(growing(page))
    await release(page)
    await page.keyboard.press('Escape')
    await expect(page.locator('.mc-popover')).toHaveCount(0)
    await page.mouse.click(1, 1)
  })
})

test('a Menu opened by ArrowDown lands at once: every frame it shows, it is whole', async ({
  page,
}) => {
  await page.evaluate(() => {
    const frames: string[] = ((window as { frames_?: string[] }).frames_ = [])
    const look = () => {
      const panel = document.querySelector('.mc-popover')
      if (panel) {
        const style = getComputedStyle(panel)
        frames.push(`${style.opacity} ${style.scale}`)
      }
      if (frames.length < 10) requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  await page.getByRole('button', { name: 'Actions' }).focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menu')).toBeVisible()
  await expect
    .poll(() =>
      page.evaluate(() => (window as { frames_?: string[] }).frames_!),
    )
    .toHaveLength(10)
  expect(
    new Set(
      await page.evaluate(() => (window as { frames_?: string[] }).frames_!),
    ),
  ).toEqual(new Set(['1 none']))
  await expectInstant(page.locator('.mc-popover'))
})

test('a second tooltip shown while one is open swaps in without growing', async ({
  page,
}) => {
  await page.evaluate(() => {
    const entered: string[] = ((window as { entered?: string[] }).entered = [])
    new MutationObserver(() => {
      for (const el of document.querySelectorAll('.mc-tooltip[data-entering]'))
        if (!entered.includes(el.textContent!)) entered.push(el.textContent!)
    }).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
    })
  })
  await opens.Tooltip(page)
  await expect(page.locator('.mc-tooltip')).toHaveText('Settings')
  await page.locator('a[href="#filters"]').hover()
  await expect(page.locator('.mc-tooltip')).toHaveText('Filters')
  expect(
    await page.evaluate(() => (window as { entered?: string[] }).entered),
  ).toEqual(['Settings'])
})

test('under both stops the Display float only fades: its clip is open before it opens', async ({
  page,
}) => {
  const panel = page.locator('.mc-display .mc-float-panel')
  const clip = () => panel.evaluate((el) => getComputedStyle(el).clipPath)
  const open = await (async () => {
    await page.getByRole('button', { name: 'Display' }).click()
    await page.evaluate(() =>
      Promise.all(document.getAnimations().map((a) => a.finished)),
    )
    const open = await clip()
    await page.keyboard.press('Escape')
    await expect(panel).toBeHidden()
    return open
  })()
  await stops(page, async () => {
    expect(await clip()).toBe(open)
  })
})
