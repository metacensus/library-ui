import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './shared'
import {
  expectFoldCloses,
  expectFoldStaysClosedNarrowing,
} from './rules/fold.js'
import { landed } from './rules/motion.js'

/** Mounts Rail; with `routed`, each section's `linkProps` routes its click to
 *  `window.calls` and keeps the page where it is, as a client router does.
 *  With `icons`, each section holds a labelled `CheckIcon` and the last label
 *  wraps in the rail's 15rem, the width `SectionShell` gives it. */
const mount = (page: Page, count: number, routed = false, icons = false) =>
  page.evaluate(
    ([count, routed, icons]) => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Rail'),
          h(
            'div',
            { style: icons ? { maxWidth: '15rem' } : undefined },
            h(ui.Rail, {
              sections: Array.from({ length: count as number }, (_, i) => ({
                href: `#section-${i + 1}`,
                label:
                  icons && i === (count as number) - 1
                    ? `Section ${i + 1}, whose long label wraps onto a second line`
                    : `Section ${i + 1}`,
                current: i === 1,
                ...(icons && { icon: h(ui.CheckIcon, { label: 'Check' }) }),
                ...(routed && {
                  linkProps: {
                    onClick: (event: { preventDefault(): void }) => {
                      event.preventDefault()
                      calls.push([`section-${i + 1}`])
                    },
                    'aria-current': i === 2 ? ('page' as const) : undefined,
                  },
                }),
              })),
            }),
          ),
        ),
      )
    },
    [count, routed, icons] as const,
  )

test('a plain href is followed and the current section marked', async ({
  page,
}) => {
  await mount(page, 3)
  const nav = page.getByRole('navigation', { name: 'Sections' })
  await expect(nav.getByRole('link')).toHaveCount(3)
  await expect(nav.getByRole('link', { name: 'Section 2' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await nav.getByRole('link', { name: 'Section 3' }).click()
  await expect(page).toHaveURL(/#section-3$/)
})

test('a section’s linkProps route its click, its own href and current win, and a router’s aria-current shows where the app marks none', async ({
  page,
}) => {
  await mount(page, 3, true)
  const nav = page.getByRole('navigation', { name: 'Sections' })
  await nav.getByRole('link', { name: 'Section 1' }).click()
  expect(await page.evaluate(() => window.calls)).toEqual([['section-1']])
  await expect(page).not.toHaveURL(/#section-1$/)
  await expect(nav.getByRole('link', { name: 'Section 1' })).toHaveAttribute(
    'href',
    '#section-1',
  )
  await expect(nav.getByRole('link', { name: 'Section 2' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(nav.getByRole('link', { name: 'Section 3' })).toHaveAttribute(
    'aria-current',
    'page',
  )
})

test('at 375px the page does not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  for (const [routed, icons] of [
    [false, false],
    [true, false],
    [false, true],
  ] as const) {
    await mount(page, 12, routed, icons)
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      ),
      `routed ${routed}, icons ${icons}`,
    ).toBe(false)
  }
})

test(
  'axe passes with and without linkProps and icons, in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    for (const [routed, icons] of [
      [false, false],
      [true, false],
      [false, true],
    ] as const) {
      await mount(page, 3, routed, icons)
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme })
        await page.evaluate(() => {
          document.body.style.background = 'var(--mc-ground)'
          document.body.style.color = 'var(--mc-ink)'
        })
        expect(
          (await new AxeBuilder({ page }).analyze()).violations,
          `routed ${routed}, icons ${icons}, ${scheme}`,
        ).toEqual([])
      }
    }
  },
)

test('without icons, no icon span is drawn and each link holds only its label', async ({
  page,
}) => {
  await mount(page, 3)
  const nav = page.getByRole('navigation', { name: 'Sections' })
  await expect(nav.locator('.mc-rail-icon')).toHaveCount(0)
  for (const [i, html] of (
    await nav
      .getByRole('link')
      .evaluateAll((a) => a.map((l) => [l.children.length, l.textContent]))
  ).entries()) {
    expect(html).toEqual([1, `Section ${i + 1}`])
  }
})

test('an icon is hidden from readers, so each link is named by its label', async ({
  page,
}) => {
  await mount(page, 3, false, true)
  const nav = page.getByRole('navigation', { name: 'Sections' })
  for (const name of [
    'Section 1',
    'Section 2',
    'Section 3, whose long label wraps onto a second line',
  ]) {
    await expect(nav.getByRole('link', { name, exact: true })).toHaveCount(1)
  }
  await expect(nav.getByRole('img')).toHaveCount(0)
  await expect(nav.locator('.mc-rail-icon[aria-hidden="true"]')).toHaveCount(3)
})

test('an icon takes its link’s ink at rest, current and hovered, in light and dark', async ({
  page,
}) => {
  await mount(page, 3, false, true)
  const nav = page.getByRole('navigation', { name: 'Sections' })
  const inks = (n: number) =>
    nav
      .getByRole('link')
      .nth(n)
      .evaluate((a) => [
        getComputedStyle(a).color,
        getComputedStyle(a.querySelector('.mc-rail-icon')!).color,
      ])
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    const [restLink, restIcon] = await inks(0)
    expect(restIcon, scheme).toBe(restLink)
    const [curLink, curIcon] = await inks(1)
    expect(curIcon, scheme).toBe(curLink)
    expect(curLink, scheme).not.toBe(restLink)
    await nav.getByRole('link').nth(0).hover()
    const [hovLink, hovIcon] = await inks(0)
    expect(hovIcon, scheme).toBe(hovLink)
    expect(hovLink, scheme).not.toBe(restLink)
    await page.mouse.move(0, 0)
  }
})

test('icons line up in a column, centred on their label’s first line, at 1280px and in the fold', async ({
  page,
}) => {
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 800 })
    await mount(page, 3, false, true)
    const nav = page.getByRole('navigation', { name: 'Sections' })
    if (width === 375) {
      await nav.locator('.mc-nav-menu').click()
      // Measured grown in, not mid-scale.
      await landed(page)
    }
    const rows = await nav.getByRole('link').evaluateAll((links) =>
      links.map((a) => {
        const icon = a.querySelector('.mc-rail-icon')!.getBoundingClientRect()
        const link = a.getBoundingClientRect()
        const range = document.createRange()
        range.selectNodeContents(a.lastChild!)
        const lines = range.getClientRects()
        const line = lines[0]!
        return {
          left: icon.left,
          right: icon.right,
          labelLeft: line.left,
          wrapLeft: lines[1]?.left,
          centre: icon.top + icon.height / 2,
          top: line.top,
          bottom: line.bottom,
          height: link.height,
        }
      }),
    )
    expect(new Set(rows.map((r) => r.left)).size, `${width}px`).toBe(1)
    for (const r of rows) {
      expect(r.centre, `${width}px`).toBeGreaterThanOrEqual(r.top)
      expect(r.centre, `${width}px`).toBeLessThanOrEqual(r.bottom)
    }
    for (const r of rows) {
      expect(r.labelLeft, `${width}px`).toBeGreaterThanOrEqual(r.right)
    }
    expect(rows[2]!.wrapLeft, `${width}px`).toBe(rows[2]!.labelLeft)
    expect(rows[2]!.height, `${width}px`).toBeGreaterThan(rows[0]!.height)
  }
})

test('below 48rem a followed link closes the open fold, by click or Enter, and a modifier click leaves it open', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await mount(page, 3, true)
  await expectFoldCloses(
    page,
    page.getByRole('navigation', { name: 'Sections' }),
    page.locator('.mc-rail-panel'),
    ['Section 1', 'Section 3'],
    ['section-1', 'section-3'],
  )
})

test('narrowed across 48rem, the closed fold draws no desktop column', async ({
  page,
}) => {
  await mount(page, 3)
  await expectFoldStaysClosedNarrowing(page, page.locator('.mc-rail-panel'))
})

test('the current section is bold over its tint and bar, and the narrow toggle names it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await mount(page, 3)
  const nav = page.getByRole('navigation', { name: 'Sections' })
  await expect(
    nav.getByRole('checkbox', { name: 'Sections: Section 2' }),
  ).toBeAttached()
  await expect(nav.locator('.mc-nav-menu')).toContainText('Section 2')
  await nav.locator('.mc-nav-menu').click()
  const current = nav.locator('a[aria-current="page"]')
  await expect(current.locator('.mc-steady')).toHaveCSS('font-weight', '700')
  await expect(current).toHaveCSS('border-left-width', '3px')
})

/** A collapsible Rail in a SectionShell, its sections iconed, one counted,
 *  and a settings section at its end. */
const mountShell = (page: Page) =>
  page.evaluate(() => {
    const { ui, h, mount } = window.harness
    new Function(ui.displayScript)()
    const section = (label: string, extra = {}) => ({
      href: `#${label.toLowerCase()}`,
      label,
      icon: h(ui.CheckIcon),
      ...extra,
    })
    return mount(
      h(
        ui.SectionShell,
        {
          rail: h(ui.Rail, {
            collapsible: true,
            sections: [
              section('Topics', { current: true }),
              section('Votes', { count: 3, countLabel: '3 votes waiting' }),
            ],
            footerSections: [section('Settings')],
          }),
        },
        h('h1', null, 'Topics'),
      ),
    )
  })

test('a count is heard as its countLabel, and footerSections sit at the panel’s end', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.evaluate(() => localStorage.clear())
  await mountShell(page)
  const nav = page.getByRole('navigation', { name: 'Sections' })
  await expect(
    nav.getByRole('link', { name: /^Votes\s*,\s*3 votes waiting$/ }),
  ).toBeVisible()
  const settings = (await nav
    .getByRole('link', { name: 'Settings' })
    .boundingBox())!
  const votes = (await nav.getByRole('link', { name: /Votes/ }).boundingBox())!
  expect(settings.y - (votes.y + votes.height)).toBeGreaterThan(200)
})

test('collapsed, the rail narrows to its icons, each label a Tooltip, and the choice holds across a reload before paint', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.evaluate(() => localStorage.clear())
  await mountShell(page)
  const rail = page.locator('.mc-rail')
  expect((await rail.boundingBox())!.width).toBeCloseTo(240, 0)
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  await expect(page.locator('html')).toHaveClass(/mc-rail-collapsed/)
  await expect
    .poll(async () => (await rail.boundingBox())!.width)
    .toBeCloseTo(56, 0)
  await expect(rail.locator('.mc-rail-label').first()).toHaveCSS('opacity', '0')
  const topics = page.getByRole('link', { name: 'Topics' })
  await topics.focus()
  await expect(page.locator('.mc-tooltip')).toHaveText('Topics')
  expect(await page.evaluate(() => localStorage.getItem('mc-rail'))).toBe(
    'collapsed',
  )
  await page.reload()
  // The harness runs displayScript as it mounts, where a page runs it in <head>.
  await mountShell(page)
  await expect(page.locator('html')).toHaveClass(/mc-rail-collapsed/)
  await page.getByRole('button', { name: 'Expand sidebar' }).click()
  await expect(page.locator('html')).not.toHaveClass(/mc-rail-collapsed/)
  expect(await page.evaluate(() => localStorage.getItem('mc-rail'))).toBeNull()
})

test('a rail with a section lacking an icon ignores collapsible', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(ui.Rail, {
        collapsible: true,
        sections: [{ href: '#a', label: 'A' }],
      }),
    )
  })
  await expect(
    page.getByRole('button', { name: 'Collapse sidebar' }),
  ).toHaveCount(0)
})
