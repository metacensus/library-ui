import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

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

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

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

test('axe passes with and without linkProps and icons, in light and dark', async ({
  page,
}) => {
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
})

test('without icons, no icon span is drawn and each link holds only its label', async ({
  page,
}) => {
  await mount(page, 3)
  const nav = page.getByRole('navigation', { name: 'Sections' })
  await expect(nav.locator('.mc-rail-icon')).toHaveCount(0)
  for (const [i, html] of (
    await nav.getByRole('link').evaluateAll((a) => a.map((l) => l.innerHTML))
  ).entries()) {
    expect(html).toBe(`Section ${i + 1}`)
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
    if (width === 375) await nav.getByText('Sections', { exact: true }).click()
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
  let loads = 0
  page.on('load', () => loads++)
  const nav = page.getByRole('navigation', { name: 'Sections' })
  const panel = page.locator('.mc-rail-panel')
  const open = () => nav.getByText('Sections', { exact: true }).click()
  await open()
  await expect(panel).toBeVisible()
  for (const modifier of ['ControlOrMeta', 'Shift'] as const) {
    await nav
      .getByRole('link', { name: 'Section 1' })
      .click({ modifiers: [modifier] })
    await expect(panel).toBeVisible()
  }
  await nav.getByRole('link', { name: 'Section 1' }).click()
  await expect(panel).toBeHidden()
  await open()
  await nav.getByRole('link', { name: 'Section 3' }).focus()
  await page.keyboard.press('Enter')
  await expect(panel).toBeHidden()
  expect(await page.evaluate(() => window.calls)).toEqual([
    ['section-1'],
    ['section-1'],
    ['section-1'],
    ['section-3'],
  ])
  expect(loads).toBe(0)
})
