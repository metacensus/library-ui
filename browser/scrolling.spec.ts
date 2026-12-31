import { expect, test, type Page } from '@playwright/test'
import { harness, sampler } from './origins'

test.use({ baseURL: sampler })

/** Resolves once the sampler page holds still: its fonts loaded, every
 *  island hydrated, and every DataTable measured and capped, which shortens
 *  the page. */
const settled = async (page: Page) => {
  await page.evaluate(() => document.fonts.ready.then(() => {}))
  await expect(
    page.locator(
      'astro-island[ssr], .mc-data-table .mc-data-table-scroll:not([data-measured])',
    ),
  ).toHaveCount(0)
}

test('strips contain sideways overscroll and panes contain it both ways', async ({
  page,
}) => {
  await page.goto('/feel/scrolling/')
  await settled(page)
  const style = (selector: string, pseudo?: string) =>
    page
      .locator(`.after ${selector}`)
      .first()
      .evaluate((el, pseudo) => {
        const { overscrollBehaviorX: x, overscrollBehaviorY: y } =
          getComputedStyle(el, pseudo)
        return `${x} ${y}`
      }, pseudo)
  expect(await style('.mc-tab-links')).toBe('contain auto')
  expect(await style('.mc-data-table-scroll')).toBe('contain auto')
  expect(await style('.mc-prose pre')).toBe('contain auto')
  expect(await style('.mc-chart-table', '::details-content')).toBe(
    'contain auto',
  )
  expect(await style('.mc-chat-thread')).toBe('contain contain')
  expect(await style('.mc-combobox-list')).toBe('contain contain')
  expect(await style('.mc-tab-panel')).toBe('contain contain')
  expect(await style('.mc-data-table-filters > [role="dialog"]')).toBe(
    'contain contain',
  )
})

test('a modal dialog freezes the page and releases it, in place, on close', async ({
  page,
}) => {
  await page.goto('/feel/scrolling/')
  await settled(page)
  await page.locator('#dialog').scrollIntoViewIfNeeded()
  const top = await page.evaluate(() => scrollY)
  const overflow = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).overflowY)
  await page.getByRole('button', { name: 'Open (after)' }).click()
  expect(await overflow()).toBe('hidden')
  await page.keyboard.press('Escape')
  expect(await overflow()).not.toBe('hidden')
  expect(await page.evaluate(() => scrollY)).toBe(top)
})

test('a jump to a section lands below the section bar', async ({ page }) => {
  await page.goto('/feel/scrolling/')
  await settled(page)
  // No smooth scroll applies, so the jump lands at once.
  expect(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).scrollBehavior,
    ),
  ).toBe('auto')
  await page.getByRole('link', { name: 'Anchors' }).click()
  await expect(page).toHaveURL(/#anchor$/)
  const { heading, bar } = await page.evaluate(() => ({
    heading: document.querySelector('#anchor')!.getBoundingClientRect().top,
    bar: document.querySelector('.mc-section-bar')!.getBoundingClientRect()
      .bottom,
  }))
  expect(heading).toBeGreaterThanOrEqual(bar)
})

test('keyboard focus in the section bar drops the scroll padding', async ({
  page,
  browserName,
}) => {
  await page.goto('/feel/scrolling/')
  await settled(page)
  const padding = () =>
    page.evaluate(() =>
      parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop),
    )
  expect(await padding()).toBeGreaterThan(0)
  await page.locator('.lede').click()
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  await expect(page.getByRole('link', { name: 'Strips' })).toBeFocused()
  expect(await padding()).toBe(0)
})

/** The foot of the section bar and the top StickyBar, stacked. */
const bars = (page: Page) =>
  page.evaluate(() => {
    const foot = (selector: string) =>
      document.querySelector(selector)!.getBoundingClientRect().bottom
    return { section: foot('.mc-section-bar'), top: foot('.mc-sticky-bar-top') }
  })

test('a top StickyBar sticks below the section bar, and the scroll padding clears both', async ({
  page,
}) => {
  await page.goto('/feel/scrolling/')
  await settled(page)
  const steps = page.locator('.mc-sticky-bar-top').first()
  // Into view for a frame first, so the bar's sentinel is seen to leave.
  await steps.scrollIntoViewIfNeeded()
  await page.evaluate(async () => {
    for (let n = 0; n < 2; n++) await new Promise(requestAnimationFrame)
    scrollBy(0, 400)
  })
  await expect(steps).toHaveAttribute('data-stuck')
  const { section, top } = await bars(page)
  const box = (await steps.boundingBox())!
  expect(box.y).toBeCloseTo(section, 0)
  expect(
    await page.evaluate(() =>
      parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop),
    ),
  ).toBeCloseTo(top + 4, 0)
})

test('the Compare progress and a fitted table header stick below the bars', async ({
  page,
}) => {
  await page.goto('/feel/scrolling/')
  await settled(page)
  for (const edge of [
    page.locator('.mc-compare-progress'),
    page.locator('.mc-data-table-scroll[data-fits] thead th').first(),
  ]) {
    await edge.evaluate((el) => {
      el.scrollIntoView({ block: 'start' })
      scrollBy(0, 100)
    })
    // StickyBar publishes its height from a ResizeObserver, so the edge
    // settles below it a frame or more after load.
    await expect
      .poll(
        async () =>
          (await edge.evaluate((el) => el.getBoundingClientRect().top)) -
          (await bars(page)).top,
      )
      .toBeCloseTo(0, 0)
  }
})

for (const [kind, box] of [
  ['a fitted table', '.mc-data-table-scroll[data-fits]'],
  ['a table scrolled in its box', '.mc-data-table-scroll:not([data-fits])'],
] as const)
  test(`a row focused in ${kind} lands clear of its header`, async ({
    page,
  }) => {
    await page.goto('/feel/scrolling/')
    await settled(page)
    const scroller = page.locator(box).last()
    const row = scroller.locator('tbody tr').nth(5)
    // The row sits just below the stuck header, so the one above it is under
    // the header, and moving up has to scroll.
    await row.evaluate((el) => {
      const box = el.closest<HTMLElement>('.mc-data-table-scroll')!
      const boxed = !box.hasAttribute('data-fits')
      box.scrollIntoView({ block: boxed ? 'center' : 'start' })
      const head = el.closest('table')!.tHead!.rows[0]!.cells[0]!
      const by =
        el.getBoundingClientRect().top - head.getBoundingClientRect().bottom
      if (boxed) box.scrollTop += by
      else scrollBy(0, by)
    })
    await row.locator('td').last().click()
    await page.keyboard.press('ArrowUp')
    const { focused, head } = await scroller.evaluate((el) => ({
      focused: document.activeElement!.getBoundingClientRect().top,
      head: el.querySelector('thead th')!.getBoundingClientRect().bottom,
    }))
    expect(focused).toBeGreaterThanOrEqual(head - 1)
  })

test('a header cell focused in a box scrolled down leaves the box where it is', async ({
  page,
}) => {
  await page.goto('/feel/scrolling/')
  await settled(page)
  const box = page.locator('.mc-data-table-scroll:not([data-fits])').last()
  await box.scrollIntoViewIfNeeded()
  await box.locator('thead th').last().click()
  const top = await box.evaluate((el) => (el.scrollTop = 200))
  await page.keyboard.press('ArrowLeft')
  await expect(box.locator('thead th').nth(-2)).toBeFocused()
  expect(await box.evaluate((el) => el.scrollTop)).toBe(top)
})

test("a sticky PageHeader's compact copy shows below the section bar", async ({
  page,
}) => {
  await page.goto('/feel/scrolling/')
  await settled(page)
  await page.locator('.mc-page-header').scrollIntoViewIfNeeded()
  // In steps a frame apart, so the heading is seen to leave.
  await page.evaluate(async () => {
    for (let n = 0; n < 8; n++) {
      scrollBy(0, 100)
      await new Promise(requestAnimationFrame)
    }
  })
  const copy = page.locator('.mc-page-header-condensed')
  await expect(copy).toBeVisible()
  const { section } = await bars(page)
  await expect
    .poll(() => copy.evaluate((el) => el.getBoundingClientRect().top))
    .toBeCloseTo(section, 0)
})

test('a cell focused in the scrolled columns lands clear of the held ones, and a held one leaves the scroll', async ({
  page,
}) => {
  await page.goto('/feel/scrolling/')
  await settled(page)
  const box = page.locator('.mc-data-table-scroll:not([data-fits])').last()
  const heads = box.locator('thead th')
  const held = () =>
    box.evaluate(
      (el) =>
        el.querySelector('thead .mc-data-table-lead')!.getBoundingClientRect()
          .right,
    )
  const focused = () =>
    page.evaluate(() => document.activeElement!.getBoundingClientRect().left)
  await heads.last().click()
  // From the last column to the first not held, each lands clear of them,
  // a frame after the key: React Aria scrolls it in on the next frame.
  for (let n = (await heads.count()) - 3; n > 0; n--) {
    await page.keyboard.press('ArrowLeft')
    const edge = (await held()) - 1
    await expect.poll(focused).toBeGreaterThanOrEqual(edge)
  }
  const cell = box.locator('tbody tr').first().locator('.mc-data-table-lead')
  await cell.click()
  const end = await box.evaluate((el) => {
    el.scrollLeft = el.scrollWidth
    return el.scrollLeft
  })
  await page.keyboard.press('ArrowDown')
  await expect(cell).not.toBeFocused()
  expect(await box.evaluate((el) => el.scrollLeft)).toBeCloseTo(end, 0)
})

/** Scrolls the page to the last section, then the first, and checks the
 *  section bar, which overflows, brings each current link inside its padding
 *  by its own scroll, leaving the page where it was put. */
const keepsCurrentInStrip = async (page: Page, first: string, last: string) => {
  const bar = page.locator('.mc-section-bar')
  expect(await bar.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  for (const name of [last, first]) {
    const link = bar.getByRole('link', { name, exact: true })
    const y = await page.evaluate(
      (href) => {
        const target = document.querySelector(href)!
        scrollTo(0, scrollY + target.getBoundingClientRect().top - 10)
        return scrollY
      },
      (await link.getAttribute('href'))!,
    )
    await expect(link).toHaveAttribute('aria-current', 'location')
    const inStrip = () =>
      link.evaluate((el) => {
        const a = el.getBoundingClientRect()
        const b = el.parentElement!.getBoundingClientRect()
        const room = parseFloat(getComputedStyle(el.parentElement!).paddingLeft)
        return a.left >= b.left + room - 1 && a.right <= b.right - room + 1
      })
    await expect.poll(inStrip).toBe(true)
    expect(await page.evaluate(() => scrollY)).toBe(y)
  }
}

test('on a phone, SectionBar.astro keeps its current link in the strip', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/feel/scrolling/')
  await settled(page)
  await keepsCurrentInStrip(page, 'Strips', 'Header')
})

test.describe('on the harness', () => {
  test.use({ baseURL: harness })

  test('on a phone, SectionBar keeps its current link in the strip', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto('/')
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      const ids = ['problem', 'cost', 'solution', 'people', 'evidence']
      return mount(
        h(
          'main',
          null,
          h(ui.SectionBar, {
            links: ids.map((id) => ({ href: `#${id}`, label: `The ${id}` })),
          }),
          ...ids.map((id) =>
            h('section', { id, key: id, style: { minHeight: '120vh' } }, id),
          ),
        ),
      )
    })
    await keepsCurrentInStrip(page, 'The problem', 'The evidence')
  })
})
