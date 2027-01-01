import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { runsAxe } from './review-desk'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Tabs } from '@metacensus/library-ui'
import { expectInstant, stops } from './rules/motion'
import { expectWidePadding } from './rules/pad'
import { expectSteadyWidth, withRealBold } from './rules/steady.js'
import { drawn } from './rules/contrast.js'
import { expectSaidInWords } from './rules/words'
import { expectFloats } from './rules/floats'
import { expectSurface, settled } from './rules/preview'

// @ts-expect-error: a Tabs takes links or panels, never both.
h(Tabs, { label: 'Both', links: [], panels: [] })

const pages = (count: number, current: number) =>
  Array.from({ length: count }, (_, i) => ({
    href: `#page-${i + 1}`,
    label: `Page ${i + 1}`,
    current: i === current,
  }))

// @ts-expect-error: `variant` is for link mode, never with panels.
h(Tabs, { label: 'Both', panels: [], variant: 'secondary' })

// @ts-expect-error: `start`, `end` and `fill` are for panel mode, never links.
h(Tabs, { label: 'Both', links: [], fill: true })
// @ts-expect-error: as `fill`.
h(Tabs, { label: 'Both', links: [], start: 'Title' })
// @ts-expect-error: as `fill`.
h(Tabs, { label: 'Both', links: [], end: 'Close' })

const views = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    value: `view-${i + 1}`,
    label: `View ${i + 1}`,
  }))

/** Mounts Tabs with `props` between two stops, its panels' text inputs named
 *  after their view, its `onChange` logged to `window.calls`. A `start` names
 *  a heading's link and an `end` a button; `box` is the height of a box round it. */
const mount = (page: Page, props: object) =>
  page.evaluate((props) => {
    const { ui, h, mount } = window.harness
    const calls: unknown[][] = (window.calls = [])
    const given = props as {
      panels?: { value: string; label: string; rows?: number }[]
      checked?: string[]
      pick?: string
      start?: string | false
      tall?: boolean
      end?: string
      box?: string
    }
    const { pick, start, end, box, tall, ...rest } = given
    // `tall`: a start 4rem high and an end 5rem high, over the tabs' height.
    const high = (rem: number) => tall && { style: { blockSize: `${rem}rem` } }
    const tabs = h(ui.Tabs, {
      label: 'Views',
      ...rest,
      ...(start !== undefined && {
        start: start && h('h2', { ...high(4) }, h('a', { href: '#' }, start)),
      }),
      ...(end && { end: h('button', { type: 'button', ...high(5) }, end) }),
      ...(given.checked && {
        onCheckedChange: (v: string[]) => calls.push(['checked', v]),
        ...(pick && { checkLabel: (l: string) => `${pick} ${l}` }),
      }),
      ...(given.panels && {
        panels: given.panels.map(({ rows, ...p }) => ({
          ...p,
          panel: h(
            'div',
            null,
            h('input', { 'aria-label': `${p.label} note` }),
            ...Array.from({ length: rows ?? 0 }, (_, i) =>
              h('p', null, `Row ${i + 1}`),
            ),
          ),
        })),
        onChange: (v: string) => calls.push([v]),
      }),
    } as Parameters<typeof ui.Tabs>[0])
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Tabs'),
        h('a', { href: '#' }, 'Before'),
        box
          ? h('div', { 'data-box': '', style: { blockSize: box } }, tabs)
          : tabs,
        h('section', null, h('p', null, 'The content below.')),
        h('a', { href: '#' }, 'After'),
      ),
    )
  }, props)

/** The accent-coloured run along a screenshot of `fill`, as shares of its
 *  width: where it starts and how long it is. */
const drawnShare = async (fill: Locator) => {
  const [ink, ground] = await drawn(fill.locator('..'), [
    'var(--mc-line-accent)',
    'var(--mc-card)',
  ])
  const png = await fill.screenshot()
  return fill.page().evaluate(
    async ({ data, ink, ground }) => {
      const image = new Image()
      image.src = `data:image/png;base64,${data}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const context = canvas.getContext('2d', { willReadFrequently: true })!
      context.drawImage(image, 0, 0)
      const { data: px } = context.getImageData(
        0,
        0,
        canvas.width,
        canvas.height,
      )
      const dist = (i: number, c: number[]) =>
        (px[i]! - c[0]!) ** 2 +
        (px[i + 1]! - c[1]!) ** 2 +
        (px[i + 2]! - c[2]!) ** 2
      // The element's edge may land between rows: read the one most drawn.
      let on: number[] = []
      for (let y = 0; y < canvas.height; y++) {
        const row: number[] = []
        for (let x = 0; x < canvas.width; x++) {
          const i = (y * canvas.width + x) * 4
          if (dist(i, ink) < dist(i, ground)) row.push(x)
        }
        if (row.length > on.length) on = row
      }
      return {
        start: (on[0] ?? 0) / canvas.width,
        end: ((on.at(-1) ?? -1) + 1) / canvas.width,
        width: canvas.width,
        run: on.length,
      }
    },
    { data: png.toString('base64'), ink: ink!, ground: ground! },
  )
}

const tab = (page: Page, name: string) =>
  page.getByRole('tab', { name, exact: true })
const calls = (page: Page) => page.evaluate(() => window.calls)

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test.describe('link mode', () => {
  test('a nav named by its label, the current link marked and said in words', async ({
    page,
  }) => {
    await mount(page, { links: pages(3, 1) })
    const nav = page.getByRole('navigation', { name: 'Views' })
    await expect(nav.getByRole('link')).toHaveCount(3)
    await expect(page.getByRole('tablist')).toHaveCount(0)
    const links = nav.getByRole('link')
    await expect(links.nth(1)).toHaveAttribute('aria-current', 'page')
    await expectSaidInWords(links.nth(1), ['Page 2', 'current page'])
    await expect(expectSaidInWords(links.nth(0), 'current')).rejects.toThrow(
      /said in words/,
    )
  })

  test('a link’s linkProps route its click, and its own href and current win', async ({
    page,
  }) => {
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      void mount(
        h(ui.Tabs, {
          label: 'Views',
          links: [1, 2, 3].map((n) => ({
            href: `#page-${n}`,
            label: `Page ${n}`,
            current: n === 2,
            linkProps: {
              onClick: (event: { preventDefault(): void }) => {
                event.preventDefault()
                calls.push([n])
              },
              'aria-current': n === 3 ? ('page' as const) : undefined,
            },
          })),
        }),
      )
    })
    const nav = page.getByRole('navigation', { name: 'Views' })
    await nav.getByRole('link', { name: 'Page 1' }).click()
    expect(await calls(page)).toEqual([[1]])
    await expect(page).not.toHaveURL(/#page-1$/)
    await expect(nav.getByRole('link', { name: 'Page 1' })).toHaveAttribute(
      'href',
      '#page-1',
    )
    await expect(nav.getByRole('link', { name: 'Page 2' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(nav.getByRole('link', { name: 'Page 3' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  test.describe('with JS disabled', () => {
    test.use({ javaScriptEnabled: false })

    test('the server’s markup follows a link', async ({ page }) => {
      await page.route('/tabs', (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Tabs</title><link rel="stylesheet" href="/harness.css"></head><body>${renderToStaticMarkup(
            h(Tabs, { label: 'Pages', links: pages(3, 0) }),
          )}</body></html>`,
        }),
      )
      await page.goto('/tabs')
      await page.getByRole('link', { name: 'Page 3' }).click()
      await expect(page).toHaveURL(/#page-3$/)
    })
  })

  test('moving the current link changes no tab’s width', async ({ page }) => {
    await mount(page, { links: pages(3, 0) })
    await withRealBold(page)
    const everything = page.locator('.mc-tab-links, .mc-tab-links a')
    await expectSteadyWidth(everything, () =>
      mount(page, { links: pages(3, 2) }),
    )
    await expect(
      page.locator('.mc-tab-links a[aria-current="page"] .mc-steady'),
    ).toHaveCSS('font-weight', '700')
  })
})

test.describe('secondary bar', () => {
  test('keeps its class, aria-current, the focus ring and steady widths', async ({
    page,
    browserName,
  }) => {
    await mount(page, { links: pages(3, 1), variant: 'secondary' })
    const nav = page.getByRole('navigation', { name: 'Views' })
    await expect(nav).toHaveClass('mc-tab-links mc-tab-links-secondary')
    const links = nav.getByRole('link')
    await expect(links.nth(1)).toHaveAttribute('aria-current', 'page')
    await expectSaidInWords(links.nth(1), ['Page 2', 'current page'])
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.getByRole('link', { name: 'Before' }).focus()
      await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
      const ring = await page.evaluate(() => {
        const s = getComputedStyle(document.activeElement!)
        return [s.outlineStyle, s.outlineWidth]
      })
      expect(ring, scheme).toEqual(['solid', '2px'])
    }
    await withRealBold(page)
    await expectSteadyWidth(
      page.locator('.mc-tab-links, .mc-tab-links a'),
      () => mount(page, { links: pages(3, 2), variant: 'secondary' }),
    )
  })
})

test.describe('panel mode', () => {
  const rich = () =>
    views(3).map((v, i) => ({
      ...v,
      detail: `${i + 1} of 3 checked`,
      ...(i === 0 && { progress: 0.4 }),
      ...(i === 1 && { progress: true }),
    }))

  test('a tab holds its title over a value line, and is described while in progress', async ({
    page,
  }) => {
    await mount(page, { panels: rich() })
    await expect(tab(page, 'View 1')).toBeVisible()
    await expect(page.locator('.mc-tab-detail').first()).toHaveText(
      '1 of 3 checked',
    )
    await expect(tab(page, 'View 1')).toHaveAccessibleDescription(
      '1 of 3 checked In progress, 40%',
    )
    await expect(tab(page, 'View 2')).toHaveAccessibleDescription(
      '2 of 3 checked In progress',
    )
    await expect(tab(page, 'View 3')).toHaveAccessibleDescription(
      '3 of 3 checked',
    )
    await expect(page.locator('.mc-tab-progress')).toHaveCount(2)
    await expect(page.locator('.mc-tab-progress').first()).toHaveCSS(
      'height',
      '2px',
    )
    const got = await drawnShare(page.locator('progress.mc-tab-progress-fill'))
    expect(got.run).toBeGreaterThan(0)
    expect(Math.abs(got.run - 0.4 * got.width)).toBeLessThanOrEqual(2)
    expect(got.start).toBe(0)
  })

  test('a share fills from the end the text starts at', async ({ page }) => {
    await page.evaluate(() => (document.dir = 'rtl'))
    await mount(page, {
      panels: views(2).map((v) => ({ ...v, progress: 0.4 })),
    })
    const got = await drawnShare(
      page.locator('progress.mc-tab-progress-fill').first(),
    )
    expect(Math.abs(got.run - 0.4 * got.width)).toBeLessThanOrEqual(2)
    expect(got.end).toBe(1)
  })

  test('a running progress line moves, and holds still under reduced motion', async ({
    page,
  }) => {
    await mount(page, { panels: rich() })
    const run = page.locator('.mc-tab-progress-fill[data-running]')
    await expect(run).not.toHaveCSS('animation-name', 'none')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(run).toHaveCSS('animation-name', 'none')
  })

  test('a value with a space keeps its description, and a progress that is not a number shows as running', async ({
    page,
  }) => {
    await mount(page, {
      panels: [
        { value: 'wave 1', label: 'Wave', detail: 'Open', progress: 0.5 },
        { value: 'wave 2', label: 'Late', progress: Number.NaN },
      ],
    })
    await expect(tab(page, 'Wave')).toHaveAccessibleDescription(
      'Open In progress, 50%',
    )
    await expect(tab(page, 'Late')).toHaveAccessibleDescription('In progress')
    await expect(
      page.locator('.mc-tab-progress-fill[data-running]'),
    ).toHaveCount(1)
  })

  test('the running line starts at, and runs from, the end the text starts at', async ({
    page,
  }) => {
    for (const dir of ['ltr', 'rtl']) {
      await page.goto('/')
      await page.evaluate((dir) => (document.dir = dir), dir)
      await mount(page, {
        panels: views(2).map((v, i) => ({
          ...v,
          progress: i === 0 ? 0.25 : true,
        })),
      })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      const side = await page
        .locator('.mc-tab-progress-fill[data-running]')
        .evaluate((el) => {
          const track = el.parentElement!.getBoundingClientRect()
          return el.getBoundingClientRect().left === track.left
            ? 'left'
            : 'right'
        })
      expect(side, dir).toBe(dir === 'rtl' ? 'right' : 'left')
      const sign = await page
        .locator('.mc-tab-progress-fill[data-running]')
        .evaluate((el) => getComputedStyle(el).getPropertyValue('--mc-run'))
      expect(sign.trim(), dir).toBe(dir === 'rtl' ? '-1' : '1')
    }
  })

  test.describe('on a touch screen', () => {
    test.use({ hasTouch: true, isMobile: true })
    test.skip(
      ({ browserName }) => browserName === 'firefox',
      'Firefox emulates no touch screen',
    )

    test('every checkbox shows without hover, and a tap checks its tab without choosing it', async ({
      page,
    }) => {
      await mount(page, {
        panels: views(3),
        defaultValue: 'view-2',
        checked: [],
      })
      await expect(page.locator('.mc-tab-check').first()).toHaveCSS(
        'opacity',
        '1',
      )
      await page.getByRole('checkbox', { name: 'Compare View 1' }).tap()
      expect(await calls(page)).toEqual([['checked', ['view-1']]])
      await expect(tab(page, 'View 2')).toHaveAttribute('aria-selected', 'true')
    })
  })

  test('checkboxes sit outside the tablist, Tab reaches them, and checking one never chooses its tab', async ({
    page,
    browserName,
  }) => {
    await mount(page, {
      panels: views(3),
      defaultValue: 'view-1',
      checked: ['view-3'],
    })
    const next = () =>
      page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
    await expect(page.getByRole('tablist').getByRole('checkbox')).toHaveCount(0)
    await expect(page.getByRole('tablist').locator('input')).toHaveCount(0)
    await page.getByRole('link', { name: 'Before' }).focus()
    await next()
    await expect(tab(page, 'View 1')).toBeFocused()
    await next()
    const first = page.getByRole('checkbox', { name: 'Compare View 1' })
    await expect(first).toBeFocused()
    await expect(first).toBeVisible()
    await expect(page.locator('.mc-tab-check').first()).toHaveCSS(
      'opacity',
      '1',
    )
    await page.keyboard.press('Space')
    expect(await calls(page)).toEqual([['checked', ['view-3', 'view-1']]])
    await expect(tab(page, 'View 1')).toHaveAttribute('aria-selected', 'true')
    await next()
    await expect(
      page.getByRole('checkbox', { name: 'Compare View 2' }),
    ).toBeFocused()
    await page.keyboard.press('Space')
    await expect(tab(page, 'View 1')).toHaveAttribute('aria-selected', 'true')
    expect((await calls(page)).map((c) => c[0])).toEqual(['checked', 'checked'])
    await expect(
      page.getByRole('checkbox', { name: 'Compare View 3' }),
    ).toBeChecked()
    await next()
    await expect(
      page.getByRole('checkbox', { name: 'Compare View 3' }),
    ).toBeFocused()
    await next()
    await expect(
      page.getByRole('textbox', { name: 'View 1 note' }),
    ).toBeFocused()
  })

  test('clicking a checkbox reached by the pointer checks it and keeps the chosen tab; hover elsewhere does not hide a focused tab’s box', async ({
    page,
  }) => {
    await mount(page, { panels: views(3), defaultValue: 'view-2', checked: [] })
    const box = page.getByRole('checkbox', { name: 'Compare View 1' })
    await tab(page, 'View 1').hover()
    await box.click()
    expect(await calls(page)).toEqual([['checked', ['view-1']]])
    await expect(tab(page, 'View 2')).toHaveAttribute('aria-selected', 'true')
    await tab(page, 'View 2').focus()
    await tab(page, 'View 3').hover()
    await expect(page.locator('.mc-tab-check').nth(1)).toHaveCSS('opacity', '1')
    await expect(page.locator('.mc-tab-check').nth(2)).toHaveCSS('opacity', '1')
  })

  test('a checkbox sits inside its tab’s end corner, in either direction', async ({
    page,
  }) => {
    for (const dir of ['ltr', 'rtl']) {
      await page.goto('/')
      await page.evaluate((dir) => (document.dir = dir), dir)
      await mount(page, { panels: views(2), checked: [] })
      await tab(page, 'View 1').hover()
      const fit = await page.evaluate((dir) => {
        const t = document.querySelector('.mc-tab')!.getBoundingClientRect()
        const b = document
          .querySelector('.mc-tab-check input')!
          .getBoundingClientRect()
        return dir === 'rtl'
          ? [b.left >= t.left, b.right <= t.left + t.width / 2]
          : [b.right <= t.right, b.left >= t.left + t.width / 2]
      }, dir)
      expect(fit, dir).toEqual([true, true])
    }
  })

  test('a checkbox shows on its tab’s hover and while checked, and checkLabel names it', async ({
    page,
  }) => {
    await mount(page, {
      panels: views(3),
      checked: ['view-3'],
    })
    const box = (n: number) => page.locator('.mc-tab-check').nth(n)
    await expect(box(0)).toHaveCSS('opacity', '0')
    await expect(box(2)).toHaveCSS('opacity', '1')
    await tab(page, 'View 1').hover()
    await expect(box(0)).toHaveCSS('opacity', '1')
    await page.mouse.move(0, 400)
    await expect(box(0)).toHaveCSS('opacity', '0')
    await mount(page, {
      panels: views(2),
      checked: [],
      pick: 'Pick',
    })
    await expect(
      page.getByRole('checkbox', { name: 'Pick View 1' }),
    ).toHaveCount(1)
  })

  test('a named tablist and one tabpanel, labelled by the chosen tab', async ({
    page,
  }) => {
    await mount(page, { panels: views(3), defaultValue: 'view-2' })
    const list = page.getByRole('tablist', { name: 'Views' })
    await expect(list.getByRole('tab')).toHaveCount(3)
    await expect(page.getByRole('tabpanel')).toHaveCount(1)
    await expect(page.getByRole('tabpanel', { name: 'View 2' })).toBeVisible()
    await expectSaidInWords(tab(page, 'View 2'), ['View 2', 'selected'])
    await expect(
      expectSaidInWords(tab(page, 'View 1'), 'selected'),
    ).rejects.toThrow(/said in words/)
  })

  test('arrows, Home and End move and choose, and Tab moves into the panel', async ({
    page,
    browserName,
  }) => {
    await mount(page, { panels: views(3) })
    await page.getByRole('link', { name: 'Before' }).focus()
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
    await expect(tab(page, 'View 1')).toBeFocused()
    for (const [key, name] of [
      ['ArrowRight', 'View 2'],
      ['End', 'View 3'],
      ['ArrowRight', 'View 1'],
      ['Home', 'View 1'],
      ['ArrowLeft', 'View 3'],
    ] as const) {
      await page.keyboard.press(key)
      await expect(tab(page, name), key).toBeFocused()
      await expect(tab(page, name), key).toHaveAttribute(
        'aria-selected',
        'true',
      )
    }
    expect(await calls(page)).toEqual([
      ['view-2'],
      ['view-3'],
      ['view-1'],
      ['view-3'],
    ])
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
    await expect(
      page.getByRole('textbox', { name: 'View 3 note' }),
    ).toBeFocused()
  })

  test('a value typed in one panel survives switching away and back', async ({
    page,
  }) => {
    await mount(page, { panels: views(2) })
    await page.getByRole('textbox', { name: 'View 1 note' }).fill('Kept')
    await tab(page, 'View 2').click()
    await expect(
      page.getByRole('textbox', { name: 'View 1 note' }),
    ).toBeHidden()
    await tab(page, 'View 1').click()
    await expect(
      page.getByRole('textbox', { name: 'View 1 note' }),
    ).toHaveValue('Kept')
  })

  test('controlled, it reports a choice and shows only the value it is given', async ({
    page,
  }) => {
    await mount(page, { panels: views(2), value: 'view-1' })
    await tab(page, 'View 2').click()
    expect(await calls(page)).toEqual([['view-2']])
    await expect(tab(page, 'View 1')).toHaveAttribute('aria-selected', 'true')
  })

  test('choosing a tab changes no tab’s width', async ({ page }) => {
    await mount(page, { panels: views(3) })
    await withRealBold(page)
    const everything = page.locator('.mc-tab-list, .mc-tab')
    await expectSteadyWidth(everything, () => tab(page, 'View 3').click())
    await expectSteadyWidth(everything, () => tab(page, 'View 1').click())
  })

  test('the focus ring shows on the focused tab, in light and dark', async ({
    page,
    browserName,
  }) => {
    await mount(page, { panels: views(2) })
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.getByRole('link', { name: 'Before' }).focus()
      await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
      const ring = await page.evaluate(() => {
        const s = getComputedStyle(document.activeElement!)
        return [s.outlineStyle, s.outlineWidth]
      })
      expect(ring, scheme).toEqual(['solid', '2px'])
    }
  })
})

test.describe('beside its tabs, and filling its container', () => {
  const chrome = { start: 'Responses', end: 'Close' }

  test('start and end share the tabs’ line outside the tablist, with one hairline under all three', async ({
    page,
  }) => {
    await mount(page, { panels: views(3), ...chrome })
    const list = page.getByRole('tablist', { name: 'Views' })
    await expect(list.getByRole('heading')).toHaveCount(0)
    await expect(list.getByRole('button')).toHaveCount(0)
    const line = await page.evaluate(() => {
      const box = (el: Element) => el.getBoundingClientRect()
      const start = document.querySelector('.mc-tab-start')!
      const end = document.querySelector('.mc-tab-end')!
      const list = document.querySelector('[role="tablist"]')!
      const bar = document.querySelector('.mc-tab-bar')!
      const tab = document.querySelector('[role="tab"][aria-selected="true"]')!
      return {
        order: [
          box(start).right,
          box(list).left,
          box(list).right,
          box(end).left,
        ],
        bottoms: [box(start).bottom, box(bar).bottom, box(end).bottom],
        tab: box(tab).bottom,
        foot:
          box(bar).bottom - parseFloat(getComputedStyle(bar).borderBottomWidth),
        lines: [start, bar, end].map((el) => {
          const s = getComputedStyle(el)
          return [s.borderBottomWidth, s.borderBottomColor]
        }),
        heading: box(start.querySelector('h2')!),
        row: box(document.querySelector('.mc-tab-row')!),
      }
    })
    expect(line.order[0]).toBeLessThanOrEqual(line.order[1]! + 0.5)
    expect(line.order[2]).toBeLessThanOrEqual(line.order[3]! + 0.5)
    for (const bottom of line.bottoms)
      expect(bottom).toBeCloseTo(line.bottoms[1]!, 0)
    expect(line.tab).toBeCloseTo(line.foot, 0)
    expect(new Set(line.lines.map(String)).size).toBe(1)
    expect(line.lines[0]![0]).toBe('1px')
    expect(line.heading.top).toBeGreaterThanOrEqual(line.row.top - 0.5)
    expect(line.heading.bottom).toBeLessThanOrEqual(line.row.bottom + 0.5)
  })

  test('in either direction, start sits at the line’s start', async ({
    page,
  }) => {
    for (const dir of ['ltr', 'rtl'] as const) {
      await page.evaluate((dir) => (document.dir = dir), dir)
      await mount(page, { panels: views(3), ...chrome })
      const [start, end] = await page.evaluate(() =>
        ['.mc-tab-start', '.mc-tab-end'].map(
          (s) => document.querySelector(s)!.getBoundingClientRect().left,
        ),
      )
      if (dir === 'ltr') expect(start, dir).toBeLessThan(end!)
      else expect(start, dir).toBeGreaterThan(end!)
    }
  })

  test('at 375px the tabs that do not fit go under More while start and end hold their place', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    // Short start and end, so the bar keeps room for a tab and More in every
    // engine's type; a bar narrower than one tab and More scrolls itself.
    await mount(page, { panels: views(9), start: 'Ask', end: 'Go' })
    const more = page.locator('.mc-tab-bar').getByRole('button', {
      name: 'More',
    })
    await expect(more).toBeVisible()
    const place = () =>
      page.evaluate(() => {
        const at = (s: string) =>
          document.querySelector(s)!.getBoundingClientRect()
        const start = at('.mc-tab-start')
        const list = at('[role="tablist"]')
        const end = at('.mc-tab-end')
        return {
          tabs: document.querySelectorAll('[role="tab"]').length,
          start: [start.left, start.width],
          end: [end.right, end.width],
          between:
            start.right <= list.left + 0.5 && list.right <= end.left + 0.5,
          page:
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        }
      })
    await expect.poll(async () => (await place()).page).toBe(false)
    const before = await place()
    expect(before.tabs).toBeGreaterThanOrEqual(1)
    expect(before.tabs).toBeLessThanOrEqual(8)
    expect(before.between).toBe(true)
    expect(before.start[0]).toBeGreaterThanOrEqual(0)
    expect(before.end[0]).toBeLessThanOrEqual(375)
    await more.click()
    await page.getByRole('menuitem', { name: 'View 9' }).click()
    await expect(tab(page, 'View 9')).toHaveAttribute('aria-selected', 'true')
    const after = await place()
    expect(after.between).toBe(true)
    expect(after.start).toEqual(before.start)
    expect(after.end).toEqual(before.end)
  })

  test('at 375px a bar with a long start and end scrolls between them while they hold their place', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await mount(page, { panels: views(9), ...chrome })
    const place = () =>
      page.evaluate(() => {
        const at = (s: string) =>
          document.querySelector(s)!.getBoundingClientRect()
        const bar = document.querySelector('.mc-tab-bar')!
        const start = at('.mc-tab-start')
        const box = at('.mc-tab-bar')
        const end = at('.mc-tab-end')
        const startContent = document
          .querySelector('.mc-tab-start')!
          .lastElementChild!.getBoundingClientRect()
        const endContent = document
          .querySelector('.mc-tab-end')!
          .firstElementChild!.getBoundingClientRect()
        return {
          start: [start.left, start.right],
          end: [end.left, end.right],
          // Room each holds beyond its content: none, as neither grows.
          room: [start.right - startContent.right, endContent.left - end.left],
          between: start.right <= box.left + 0.5 && box.right <= end.left + 0.5,
          scrolls: bar.scrollWidth > bar.clientWidth,
          page:
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        }
      })
    await expect.poll(async () => (await place()).scrolls).toBe(true)
    const before = await place()
    expect(before.between).toBe(true)
    expect(before.start[0]).toBeGreaterThanOrEqual(0)
    expect(before.start[1]).toBeLessThanOrEqual(375)
    expect(before.end[0]).toBeGreaterThanOrEqual(0)
    expect(before.end[1]).toBeLessThanOrEqual(375)
    expect(before.page).toBe(false)
    expect(before.room[0]).toBeLessThanOrEqual(1)
    expect(before.room[1]).toBeLessThanOrEqual(1)
    await page
      .locator('.mc-tab-bar')
      .getByRole('button', { name: 'More' })
      .click()
    await page.getByRole('menuitem', { name: 'View 9' }).click()
    await expect(tab(page, 'View 9')).toHaveAttribute('aria-selected', 'true')
    const after = await place()
    expect(after.between).toBe(true)
    expect(after.start).toEqual(before.start)
    expect(after.end).toEqual(before.end)
    expect(after.page).toBe(false)
  })

  test('a taller start and end meet the bar’s line, and the chosen tab sits on it', async ({
    page,
  }) => {
    await mount(page, { panels: views(3), ...chrome, tall: true })
    const line = await page.evaluate(() => {
      const box = (s: string) =>
        document.querySelector(s)!.getBoundingClientRect()
      const bar = document.querySelector('.mc-tab-bar')!
      return {
        start: box('.mc-tab-start'),
        end: box('.mc-tab-end'),
        bar: box('.mc-tab-bar'),
        tab: box('[role="tab"][aria-selected="true"]').bottom,
        tabHeight: box('[role="tab"][aria-selected="true"]').height,
        foot:
          bar.getBoundingClientRect().bottom -
          parseFloat(getComputedStyle(bar).borderBottomWidth),
        heading: box('.mc-tab-start h2').height,
        button: box('.mc-tab-end button').height,
      }
    })
    // Both stand taller than the tabs, the end the tallest, setting the row.
    expect(line.heading).toBeGreaterThan(line.tabHeight)
    expect(line.button).toBeGreaterThan(line.heading)
    expect(line.bar.height).toBeCloseTo(line.end.height, 0)
    expect(line.bar.bottom).toBeCloseTo(line.start.bottom, 0)
    expect(line.bar.bottom).toBeCloseTo(line.end.bottom, 0)
    expect(line.tab).toBeCloseTo(line.foot, 0)
  })

  test('a start of false draws no wrapper', async ({ page }) => {
    await mount(page, { panels: views(3), start: false, end: 'Close' })
    await expect(page.locator('.mc-tab-start')).toHaveCount(0)
    await expect(page.locator('.mc-tab-end')).toHaveCount(1)
  })

  test('Tab runs from start through the tablist to end, then into the panel', async ({
    page,
    browserName,
  }) => {
    await mount(page, { panels: views(3), ...chrome })
    await page.getByRole('link', { name: 'Before' }).focus()
    const next = () =>
      page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
    await next()
    await expect(page.getByRole('link', { name: 'Responses' })).toBeFocused()
    await next()
    await expect(tab(page, 'View 1')).toBeFocused()
    await next()
    await expect(page.getByRole('button', { name: 'Close' })).toBeFocused()
    await next()
    await expect(
      page.getByRole('textbox', { name: 'View 1 note' }),
    ).toBeFocused()
  })

  test('with fill, the bar keeps its height and the chosen panel takes the rest, scrolling itself', async ({
    page,
  }) => {
    const panels = views(3).map((v, i) => ({ ...v, rows: i === 0 ? 60 : 1 }))
    await mount(page, { panels, ...chrome, box: '16rem' })
    const open = await page.evaluate(
      () =>
        document.querySelector('.mc-tab-row')!.getBoundingClientRect().height,
    )
    await mount(page, { panels, ...chrome, box: '16rem', fill: true })
    const sizes = () =>
      page.evaluate(() => {
        const at = (s: string) =>
          document.querySelector(s)!.getBoundingClientRect()
        const panel = document.querySelector('[role="tabpanel"]')!
        return {
          box: at('[data-box]').height,
          root: at('.mc-tabs').height,
          inside: document.querySelector('.mc-tabs')!.clientHeight,
          row: at('.mc-tab-row').height,
          panel: panel.getBoundingClientRect().height,
          scrolls: panel.scrollHeight > panel.clientHeight,
          page:
            document.documentElement.scrollHeight <=
            document.documentElement.clientHeight,
        }
      })
    const long = await sizes()
    expect(long.root).toBeCloseTo(long.box, 0)
    expect(long.row).toBeCloseTo(open, 0)
    expect(long.row + long.panel).toBeCloseTo(long.inside, 0)
    expect(long.scrolls).toBe(true)
    expect(long.page).toBe(true)
    await tab(page, 'View 2').click()
    const short = await sizes()
    expect(short.row + short.panel).toBeCloseTo(short.inside, 0)
    expect(short.scrolls).toBe(false)
  })

  test('with fill, each panel keeps its own scroll through a swap, by click and by arrow', async ({
    page,
  }) => {
    const panels = views(3).map((v) => ({ ...v, rows: 60 }))
    await mount(page, { panels, ...chrome, box: '16rem', fill: true })
    const panel = () => page.getByRole('tabpanel')
    const at = () => panel().evaluate((el) => el.scrollTop)
    const scrollTo = (y: number) =>
      panel().evaluate((el, y) => (el.scrollTop = y), y)
    await scrollTo(300)
    expect(await at()).toBe(300)
    await tab(page, 'View 2').click()
    expect(await at()).toBe(0)
    await scrollTo(120)
    await tab(page, 'View 1').click()
    expect(await at()).toBe(300)
    await tab(page, 'View 1').press('ArrowRight')
    await expect(tab(page, 'View 2')).toHaveAttribute('aria-selected', 'true')
    expect(await at()).toBe(120)
  })

  test(
    'axe passes with start, end and fill, in light and dark',
    { tag: '@chromium-only' },
    async ({ page }) => {
      await mount(page, {
        panels: views(3).map((v) => ({ ...v, rows: 30 })),
        ...chrome,
        box: '16rem',
        fill: true,
      })
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme })
        await page.evaluate(() => {
          document.body.style.background = 'var(--mc-ground)'
          document.body.style.color = 'var(--mc-ink)'
        })
        expect(
          (await new AxeBuilder({ page }).analyze()).violations,
          scheme,
        ).toEqual([])
      }
    },
  )
})

test.describe('a tab’s preview', () => {
  const about = (n: number) => `What view ${n} holds.`
  /** Three panels: the first with a value line and progress, the second
   *  previewing, the third plain; `first` previews the first as well. */
  const previewed = (first = false) =>
    views(3).map((v, i) => ({
      ...v,
      ...(i === 0 && { detail: '1 of 3 checked', progress: 0.4 }),
      ...(((i === 0 && first) || i === 1) && { preview: about(i + 1) }),
    }))
  const preview = (page: Page) => page.locator('.mc-preview')

  /** The milliseconds from `start` on the tab named `name` to a preview
   *  appearing. */
  const opensAfter = async (
    page: Page,
    name: string,
    start: 'pointerenter' | 'focus',
    act: () => Promise<unknown>,
  ) => {
    const watch = await page.evaluateHandle(
      ({ name, start }) => {
        let began: number | undefined
        const tab = [...document.querySelectorAll('[role="tab"]')].find((t) =>
          t.textContent?.startsWith(name),
        )!
        tab.addEventListener(start, () => (began ??= performance.now()))
        const opened = new Promise<number>((resolve, reject) => {
          const observer = new MutationObserver(() => {
            if (!document.querySelector('.mc-preview')) return
            observer.disconnect()
            if (began === undefined) reject(new Error(`no ${start} on ${name}`))
            else resolve(performance.now() - began)
          })
          observer.observe(document.body, { childList: true, subtree: true })
        })
        // eslint-disable-next-line no-restricted-syntax -- awaited after `act`, where the rejection fails the test
        opened.catch(() => {})
        return { opened }
      },
      { name, start },
    )
    await act()
    return watch.evaluate(({ opened }) => opened)
  }

  test('a hover opens it after its delay, it describes the tab while open, and crossing onto it keeps it open', async ({
    page,
  }) => {
    await mount(page, { panels: previewed() })
    await page.mouse.move(1, 1)
    const shown = await opensAfter(page, 'View 2', 'pointerenter', () =>
      tab(page, 'View 2').hover(),
    )
    expect(shown).toBeGreaterThanOrEqual(390)
    await expect(preview(page)).toHaveText(about(2))
    // React Aria ends the preview with a hidden Dismiss button.
    await expect(tab(page, 'View 2')).toHaveAccessibleDescription(
      `${about(2)} Dismiss`,
    )
    await preview(page).hover()
    // Longer than the 200 ms React Aria waits before it closes.
    await page.waitForTimeout(600)
    await expect(preview(page)).toBeVisible()
    await page.mouse.move(1, 1)
    await expect(preview(page)).toBeHidden()
    await expect(tab(page, 'View 2')).toHaveAccessibleDescription('')
  })

  test('keyboard focus opens it after its delay, after the value line and progress, and Escape closes it keeping focus and the choice', async ({
    page,
    browserName,
  }) => {
    await mount(page, { panels: previewed(true), defaultValue: 'view-1' })
    await page.getByRole('link', { name: 'Before' }).focus()
    const shown = await opensAfter(page, 'View 1', 'focus', () =>
      page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab'),
    )
    await expect(tab(page, 'View 1')).toBeFocused()
    expect(shown).toBeGreaterThanOrEqual(390)
    await expect(tab(page, 'View 1')).toHaveAccessibleDescription(
      `1 of 3 checked In progress, 40% ${about(1)} Dismiss`,
    )
    await page.keyboard.press('Escape')
    await expect(preview(page)).toBeHidden()
    await expect(tab(page, 'View 1')).toBeFocused()
    await expect(tab(page, 'View 1')).toHaveAttribute('aria-selected', 'true')
    await expect(tab(page, 'View 1')).toHaveAccessibleDescription(
      '1 of 3 checked In progress, 40%',
    )
    expect(await calls(page)).toEqual([])
  })

  test('Escape on its tab closes it while open, and reaches an ancestor unprevented while closed', async ({
    page,
    browserName,
  }) => {
    await mount(page, { panels: previewed(true), defaultValue: 'view-1' })
    // An ancestor that closes on an unhandled Escape, as a drawer does.
    await page.evaluate(() =>
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape')
          window.calls.push(['escape', e.defaultPrevented])
      }),
    )
    // Clicked, and so never opened.
    await page.mouse.move(1, 1)
    await tab(page, 'View 2').click()
    await page.mouse.move(1, 1)
    await expect(tab(page, 'View 2')).toBeFocused()
    await expect(preview(page)).toHaveCount(0)
    await page.keyboard.press('Escape')
    // Opened from the keyboard: its Escape closes it and goes no further, and
    // the next one, with it closed, passes on.
    await page.getByRole('link', { name: 'Before' }).focus()
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
    await expect(tab(page, 'View 2')).toBeFocused()
    await expect(preview(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(preview(page)).toBeHidden()
    await expect(tab(page, 'View 2')).toBeFocused()
    await page.keyboard.press('Escape')
    expect(await calls(page)).toEqual([
      ['view-2'],
      ['escape', false],
      ['escape', false],
    ])
  })

  test('with it open, arrows, Home and End still move and choose, and it follows focus', async ({
    page,
  }) => {
    await mount(page, { panels: previewed(true) })
    await tab(page, 'View 1').focus()
    await expect(preview(page)).toHaveText(about(1))
    for (const [key, name, shows] of [
      ['ArrowRight', 'View 2', about(2)],
      ['End', 'View 3', null],
      ['Home', 'View 1', about(1)],
    ] as const) {
      await page.keyboard.press(key)
      await expect(tab(page, name), key).toBeFocused()
      await expect(tab(page, name), key).toHaveAttribute(
        'aria-selected',
        'true',
      )
      if (shows) await expect(preview(page), key).toHaveText(shows)
      else await expect(preview(page), key).toHaveCount(0)
    }
    expect(await calls(page)).toEqual([['view-2'], ['view-3'], ['view-1']])
  })

  test('with it open, the tab controls its own panel, which it labels, and carries no popup state', async ({
    page,
  }) => {
    await mount(page, { panels: previewed(true) })
    await tab(page, 'View 1').focus()
    await expect(preview(page)).toBeVisible()
    const panel = page.getByRole('tabpanel', { name: 'View 1' })
    await expect(panel).toBeVisible()
    await expect(tab(page, 'View 1')).toHaveAttribute(
      'aria-controls',
      (await panel.getAttribute('id'))!,
    )
    for (const attribute of ['aria-expanded', 'aria-haspopup'])
      await expect(page.locator(`[role="tab"][${attribute}]`)).toHaveCount(0)
  })

  test('a press on the open panel chooses no tab', async ({ page }) => {
    await mount(page, { panels: previewed() })
    await page.mouse.move(1, 1)
    await tab(page, 'View 2').hover()
    await expect(preview(page)).toBeVisible()
    await preview(page).click()
    await expect(tab(page, 'View 1')).toHaveAttribute('aria-selected', 'true')
    expect(await calls(page)).toEqual([])
  })

  test('on the server a previewing tab renders alone', async ({ page }) => {
    await page.evaluate(
      (html) => {
        document.getElementById('root')!.innerHTML = `<main>${html}</main>`
      },
      renderToStaticMarkup(
        h(Tabs, {
          label: 'Views',
          panels: [
            { value: 'one', label: 'One', panel: 'First', preview: 'Details' },
          ],
        }),
      ),
    )
    await expect(tab(page, 'One')).toHaveAccessibleName('One')
    await expect(tab(page, 'One')).toHaveAccessibleDescription('')
    await expect(page.locator('.mc-preview')).toHaveCount(0)
  })

  test('a tab without one has the attributes it has in Tabs with none', async ({
    page,
  }) => {
    const read = () =>
      tab(page, 'View 3').evaluate((el) =>
        el
          .getAttributeNames()
          .sort()
          .map((n) => [
            n,
            /^(id|aria-controls)$/.test(n) || el.getAttribute(n),
          ]),
      )
    await mount(page, {
      panels: previewed().map((p) => ({ ...p, preview: undefined })),
    })
    const plain = await read()
    await mount(page, { panels: previewed() })
    expect(await read()).toEqual(plain)
  })

  test('axe passes with it open, on the Popover surface and the float tokens, in light and dark', async ({
    page,
  }) => {
    await mount(page, { panels: previewed() })
    await page.mouse.move(1, 1)
    await tab(page, 'View 2').hover()
    await expectSurface(preview(page), true)
    await settled(page)
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await expectFloats(preview(page), scheme)
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      if (runsAxe(page)) {
        const { violations } = await new AxeBuilder({ page })
          .disableRules(['aria-dialog-name'])
          .analyze()
        expect(violations, scheme).toEqual([])
      }
    }
  })
})

test.describe('under style-src self, with JS disabled', () => {
  test.use({ javaScriptEnabled: false })

  test('a server-rendered share draws at its width', async ({ page }) => {
    await page.route('/tabs', (route) =>
      route.fulfill({
        contentType: 'text/html',
        headers: {
          'content-security-policy': "default-src 'self'; style-src 'self'",
        },
        body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Tabs</title><link rel="stylesheet" href="/harness.css"></head><body>${renderToStaticMarkup(
          h(Tabs, {
            label: 'Views',
            panels: [
              { value: 'one', label: 'One', panel: 'First', progress: 0.4 },
            ],
          }),
        )}</body></html>`,
      }),
    )
    await page.goto('/tabs')
    await expect(page.locator('progress.mc-tab-progress-fill')).toHaveAttribute(
      'value',
      '40',
    )
  })
})

test('panel mode is one framed region, its tabs drawn as link mode’s, and link mode frames nothing below, in light and dark', async ({
  page,
}) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await mount(page, { panels: views(3), defaultValue: 'view-2' })
    const region = await page.evaluate(() => {
      const frame = getComputedStyle(document.querySelector('.mc-tabs')!)
      const bar = getComputedStyle(document.querySelector('.mc-tab-bar')!)
      const chosen = getComputedStyle(
        document.querySelector('.mc-tab[aria-selected="true"]')!,
      )
      return {
        frame: [frame.borderTopWidth, frame.borderTopLeftRadius],
        fill: frame.backgroundColor,
        line: bar.borderBottomWidth,
        top: chosen.borderTopWidth,
      }
    })
    expect(region.frame, scheme).toEqual(['1px', '10px'])
    expect(region.fill, scheme).not.toBe('rgba(0, 0, 0, 0)')
    expect(region.line, scheme).toBe('1px')
    expect(region.top, scheme).toBe('0px')

    await mount(page, { links: pages(3, 1) })
    const frame = await page.evaluate(() => {
      const nav = document.querySelector('.mc-tab-links')!
      const below = nav.nextElementSibling!
      const widths = (el: Element) => {
        const s = getComputedStyle(el)
        return [
          s.borderTopWidth,
          s.borderRightWidth,
          s.borderBottomWidth,
          s.borderLeftWidth,
        ]
      }
      return { nav: widths(nav), below: widths(below) }
    })
    expect(frame.nav, scheme).toEqual(['0px', '0px', '1px', '0px'])
    expect(frame.below, scheme).toEqual(['0px', '0px', '0px', '0px'])
  }
})

test.describe('the marker', () => {
  const marker = (page: Page) => page.locator('.mc-tab-indicator')
  /** The marker's place and width, and the current tab's, in whole pixels. */
  const placed = (page: Page, current: string) =>
    page.evaluate((current) => {
      const tab = document.querySelector<HTMLElement>(current)!
      const bar = tab.closest('[data-indicator]') as HTMLElement | null
      const box = (el: Element) => el.getBoundingClientRect()
      const mark = bar?.querySelector('.mc-tab-indicator')
      return mark
        ? {
            left: Math.round(box(mark).left - box(tab).left) || 0,
            width: Math.round(box(mark).width - box(tab).width) || 0,
          }
        : null
    }, current)

  for (const [mode, props, next, current] of [
    ['links', { links: pages(3, 0) }, 'Page 3', '[aria-current="page"]'],
    ['panels', { panels: views(3) }, 'View 3', '[aria-selected="true"]'],
  ] as const) {
    test(`${mode}: a pointer press slides one marker to the new tab, and an arrow key lands it`, async ({
      page,
    }) => {
      await mount(page, props)
      await page.evaluate(() => new Function(window.harness.ui.displayScript)())
      await expect
        .poll(() => placed(page, current))
        .toEqual({
          left: 0,
          width: 0,
        })
      await expect(page.locator('[data-indicator="live"]')).toHaveCount(1)
      // A tab's own bar gives way to the marker.
      await expect(page.locator(current).first()).toHaveCSS(
        'border-bottom-color',
        'rgba(0, 0, 0, 0)',
      )
      // A slide the runner ends before it is read still ran.
      const slid = await marker(page).evaluateHandle((el) => {
        const runs: string[] = []
        el.addEventListener('transitionrun', (event) =>
          runs.push((event as TransitionEvent).propertyName),
        )
        return runs
      })
      if (mode === 'links') {
        await page.evaluate(() =>
          document
            .querySelectorAll('.mc-tab-links a')
            .forEach((a) =>
              a.addEventListener('click', (e) => e.preventDefault()),
            ),
        )
        await page.getByRole('link', { name: next }).click()
        await mount(page, { links: pages(3, 2) })
      } else await tab(page, next).click()
      await expect
        .poll(() => slid.evaluate((runs) => runs))
        .toContain('transform')
      await expect
        .poll(() => placed(page, current))
        .toEqual({
          left: 0,
          width: 0,
        })
      if (mode === 'panels') {
        await tab(page, 'View 3').focus()
        await page.keyboard.press('ArrowLeft')
        await expectInstant(marker(page))
        await expect
          .poll(() => placed(page, current))
          .toEqual({
            left: 0,
            width: 0,
          })
      }
    })
  }

  test('under reduced motion the marker does not move', async ({ page }) => {
    await mount(page, { panels: views(3) })
    await stops(page, async () => {
      await tab(page, 'View 2').click()
      await expectInstant(marker(page))
      await tab(page, 'View 1').click()
    })
  })

  test.describe('with JS disabled', () => {
    test.use({ javaScriptEnabled: false })

    test('the current tab draws its own bar, and no marker shows', async ({
      page,
    }) => {
      await page.route('/tabs', (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Tabs</title><link rel="stylesheet" href="/harness.css"></head><body>${renderToStaticMarkup(
            h(Tabs, { label: 'Pages', links: pages(3, 1) }),
          )}</body></html>`,
        }),
      )
      await page.goto('/tabs')
      const current = page.locator('[aria-current="page"]')
      await expect(current).toHaveCSS('border-bottom-width', '3px')
      await expect(current).not.toHaveCSS(
        'border-bottom-color',
        'rgba(0, 0, 0, 0)',
      )
      await expect(page.locator('.mc-tab-indicator')).toBeHidden()
    })
  })
})

test('a tab’s count follows its label and is heard as its countLabel', async ({
  page,
}) => {
  await mount(page, {
    links: [
      {
        href: '#a',
        label: 'Steps',
        current: true,
        count: 3,
        countLabel: '3 next steps',
      },
      { href: '#b', label: 'Done' },
    ],
  })
  const link = page.getByRole('link', { name: /^Steps\s*,\s*3 next steps$/ })
  await expect(link).toBeVisible()
  await expect(link.locator('.mc-nav-count')).toHaveText('3')
  await expect(link.locator('.mc-nav-count')).toHaveAttribute(
    'aria-hidden',
    'true',
  )
  await expect(link.locator('.mc-nav-count')).toHaveCSS(
    'font-variant-numeric',
    'tabular-nums',
  )
  await mount(page, {
    panels: [
      { value: 'a', label: 'Votes', count: 2, countLabel: '2 votes waiting' },
      { value: 'b', label: 'Notes' },
    ],
  })
  await expect(
    page.getByRole('tab', { name: /^Votes\s*,\s*2 votes waiting$/ }),
  ).toBeVisible()
})

test('a panel pads its sides about twice its top and bottom', async ({
  page,
}) => {
  await mount(page, { panels: views(3) })
  await expectWidePadding(page.getByRole('tabpanel'))
})

test('a secondary bar under a primary reads apart, with one hairline, in light and dark', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(ui.Tabs, {
          label: 'Primary',
          links: [
            { href: '#a', label: 'A', current: true },
            { href: '#b', label: 'B' },
          ],
        }),
        h(ui.Tabs, {
          label: 'Secondary',
          variant: 'secondary',
          links: [
            { href: '#c', label: 'C', current: true },
            { href: '#d', label: 'D' },
          ],
        }),
      ),
    )
  })
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    const read = await page.evaluate(() => {
      const bar = (name: string) => {
        const nav = document.querySelector(`nav[aria-label="${name}"]`)!
        const link = nav.querySelector('a[aria-current="page"]')!
        const n = getComputedStyle(nav)
        const l = getComputedStyle(link)
        return {
          size: parseFloat(n.fontSize),
          marker: l.borderBottomWidth,
          pad: parseFloat(l.paddingTop),
          line: n.borderBottomWidth,
        }
      }
      return { primary: bar('Primary'), secondary: bar('Secondary') }
    })
    expect(read.secondary.size, scheme).toBeLessThan(read.primary.size)
    expect([read.primary.marker, read.secondary.marker], scheme).toEqual([
      '3px',
      '2px',
    ])
    expect(read.secondary.pad, scheme).toBeLessThan(read.primary.pad)
    expect([read.primary.line, read.secondary.line], scheme).toEqual([
      '1px',
      '0px',
    ])
  }
})

test('at 375px the tabs that do not fit sit in More, the current one stays shown, and nothing scrolls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  for (const [mode, props, role, current, other] of [
    ['links', { links: pages(9, 7) }, 'link', 'Page 8', 'Page 9'],
    [
      'panels',
      { panels: views(9), defaultValue: 'view-8' },
      'tab',
      'View 8',
      'View 9',
    ],
  ] as const) {
    // A fresh page, so panel mode's Tabs is not link mode's, re-rendered.
    await page.goto('/')
    await mount(page, props)
    const bar = page.locator('.mc-tab-links, .mc-tab-bar')
    const more = bar.getByRole('button', { name: 'More' })
    await expect(more, mode).toBeVisible()
    await expect(page.getByRole(role, { name: current }), mode).toBeVisible()
    await expect(page.getByRole(role, { name: other }), mode).toBeHidden()
    // The overflow settles over a ResizeObserver's frames.
    await expect
      .poll(
        () =>
          bar.evaluate((el) => [
            el.scrollWidth > el.clientWidth,
            document.documentElement.scrollWidth >
              document.documentElement.clientWidth,
          ]),
        { message: mode },
      )
      .toEqual([false, false])
    await more.click()
    await page.getByRole('menuitem', { name: other }).click()
    if (mode === 'panels') {
      await expect(tab(page, other)).toHaveAttribute('aria-selected', 'true')
      await expect(tab(page, other)).toBeVisible()
    } else await expect(page).toHaveURL(/#page-9$/)
  }
})

test.describe('at 375px with JS disabled', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 375, height: 800 } })

  test('a bar wider than its row scrolls itself, its far edge faded, and the page does not', async ({
    page,
    browserName,
  }) => {
    await page.route('/tabs', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Tabs</title><link rel="stylesheet" href="/harness.css"></head><body>${renderToStaticMarkup(
          h(Tabs, { label: 'Pages', links: pages(9, 0) }),
        )}</body></html>`,
      }),
    )
    await page.goto('/tabs')
    const bar = page.locator('.mc-tab-links')
    const read = await bar.evaluate((el) => ({
      bar: el.scrollWidth > el.clientWidth,
      page:
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
      fade: getComputedStyle(el).getPropertyValue('--mc-fade-end'),
    }))
    expect([read.bar, read.page]).toEqual([true, false])
    // Firefox runs no scroll timelines, so it fades nothing.
    if (browserName !== 'firefox') expect(read.fade).toBe('24px')
  })
})

for (const [mode, props] of [
  ['links', { links: pages(3, 1) }],
  ['secondary', { links: pages(3, 1), variant: 'secondary' }],
  ['panels', { panels: views(3), defaultValue: 'view-2' }],
  [
    'panels with detail, checks and progress',
    {
      panels: views(3).map((v, i) => ({
        ...v,
        detail: 'A value',
        progress: i === 0 ? 0.5 : i === 1 ? true : undefined,
      })),
      checked: ['view-2'],
    },
  ],
] as const) {
  test(
    `axe passes in ${mode}, in light and dark`,
    { tag: '@chromium-only' },
    async ({ page }) => {
      await mount(page, props)
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme })
        await page.evaluate(() => {
          document.body.style.background = 'var(--mc-ground)'
          document.body.style.color = 'var(--mc-ink)'
        })
        expect(
          (await new AxeBuilder({ page }).analyze()).violations,
          `${mode}, ${scheme}`,
        ).toEqual([])
      }
    },
  )
}
