import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Tabs } from '@metacensus/library-ui'
import { expectInstant, stops } from './rules/motion'
import { expectWidePadding } from './rules/pad'
import { expectSteadyWidth, withRealBold } from './rules/steady.js'
import { expectSaidInWords } from './rules/words'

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

const views = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    value: `view-${i + 1}`,
    label: `View ${i + 1}`,
  }))

/** Mounts Tabs with `props` between two stops, its panels' text inputs named
 *  after their view, its `onChange` logged to `window.calls`. */
const mount = (page: Page, props: object) =>
  page.evaluate((props) => {
    const { ui, h, mount } = window.harness
    const calls: unknown[][] = (window.calls = [])
    const given = props as {
      panels?: { value: string; label: string }[]
    }
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Tabs'),
        h('a', { href: '#' }, 'Before'),
        h(ui.Tabs, {
          label: 'Views',
          ...props,
          ...(given.panels && {
            panels: given.panels.map((p) => ({
              ...p,
              panel: h('input', { 'aria-label': `${p.label} note` }),
            })),
            onChange: (v: string) => calls.push([v]),
          }),
        } as Parameters<typeof ui.Tabs>[0]),
        h('section', null, h('p', null, 'The content below.')),
        h('a', { href: '#' }, 'After'),
      ),
    )
  }, props)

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
      const running = await marker(page).evaluate(
        (el) => el.getAnimations().length,
      )
      expect(running).toBe(1)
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

test('axe passes in link, secondary and panel mode, in light and dark', async ({
  page,
}) => {
  for (const [mode, props] of [
    ['links', { links: pages(3, 1) }],
    ['secondary', { links: pages(3, 1), variant: 'secondary' }],
    ['panels', { panels: views(3), defaultValue: 'view-2' }],
  ] as const) {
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
  }
})
