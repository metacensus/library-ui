import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { DataTable } from '@metacensus/library-ui'
import { expectProseLink } from './rules/link'
import { expectSaidInWords } from './rules/words'
import { expectFadeOnly, expectInstant, landed, stops } from './rules/motion'

const COUNTRIES = ['Chile', 'Perú', 'Kenya', 'Japan', 'Ghana']
const rows = Array.from({ length: 30 }, (_, i) => ({
  id: i,
  name: `Wave ${i + 1}`,
  country: COUNTRIES[i % 5]!,
  year: 2000 + (i % 7),
  licence: i % 2 ? 'CC0' : 'CC BY',
}))
const columns = [
  { key: 'name', header: 'Name', sortable: true },
  { key: 'country', header: 'Country', sortable: true },
  { key: 'year', header: 'Year', sortable: true },
  { key: 'id', header: 'Id' },
  { key: 'licence', header: 'Licence', hidden: true },
]
const surveys = { label: 'Surveys', rows, columns, defaultPageSize: 10 }

const facetColumns = columns.map((c) =>
  c.key === 'country'
    ? { ...c, facet: true as const }
    : c.key === 'licence'
      ? { ...c, facet: ['CC BY', 'CC0'] }
      : c,
)

type Also = 'facets' | 'texts' | 'selected' | 'page' | 'open'

/** Mounts Surveys with `props` between two links, each change logged to
 *  `window.calls`, and those of `also` too. */
const mount = async (page: Page, props: object = {}, also: Also[] = []) => {
  await page.evaluate(
    ({ surveys, props, also }) => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      const log = (name: string) => (v: unknown) => calls.push([name, v])
      const extra = {
        facets: { onFacetsChange: log('facets') },
        texts: { onTextFiltersChange: log('texts') },
        selected: { onSelectedChange: log('selected') },
        page: { onPageChange: log('page') },
        open: { onOpen: (r: { id: number }) => calls.push(['open', r.id]) },
      }
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Data'),
          h('a', { href: '#' }, 'Before'),
          h(ui.DataTable<(typeof surveys.rows)[number]>, {
            ...surveys,
            rowKey: (r) => r.id,
            onSortChange: log('sort'),
            onFilterChange: log('filter'),
            onPageSizeChange: log('size'),
            onVisibleColumnsChange: log('columns'),
            ...Object.assign({}, ...also.map((a) => extra[a])),
            ...props,
          }),
          h('a', { href: '#' }, 'After'),
        ),
      )
    },
    { surveys, props, also },
  )
  // The harness resolves at React's first commit, before the table's rows.
  await expect(headers(page).first()).toBeVisible()
}

const unhydrated = (page: Page, props: object = {}) =>
  page.evaluate(
    (html) => {
      document.getElementById('root')!.innerHTML =
        `<main><h1>Data</h1>${html}</main>`
    },
    renderToString(
      createElement(DataTable<(typeof rows)[number]>, {
        ...surveys,
        rowKey: (r) => r.id,
        ...props,
      }),
    ),
  )

const grid = (page: Page) => page.getByRole('grid', { name: 'Surveys' })
const header = (page: Page, name: string) =>
  page.getByRole('columnheader', { name })
const shownRows = (page: Page) => grid(page).locator('tbody [role="rowheader"]')
const headers = (page: Page) => grid(page).getByRole('columnheader')
const range = (page: Page) => page.locator('.mc-pager-status')
const count = (page: Page) => page.locator('.mc-data-table-total')
/** What a reader hears of `locator`: its text less what is hidden from
 *  assistive tech, as an Odometer's rolling digits are. */
const heard = (locator: Locator) =>
  locator.evaluate((el) => {
    const copy = el.cloneNode(true) as Element
    copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove())
    return copy.textContent!.replace(/\s+/g, ' ').trim()
  })
/** Expects the toolbar's count to say `n` rows pass, the pager the range
 *  `shown`, or no pager at `null`, and the selection bar `selected`, or no
 *  bar. */
const expectStatus = async (
  page: Page,
  shown: string | null,
  n: number,
  selected = 0,
) => {
  if (selected) {
    await expect
      .poll(() => heard(page.locator('.mc-data-table-picked')))
      .toBe(`${selected} selected`)
  } else {
    await expect(page.locator('.mc-data-table-picked')).toHaveCount(0)
    await expect
      .poll(() => heard(count(page)))
      .toMatch(new RegExp(`^${n}( of \\d+)? rows?$`))
  }
  if (shown === null) await expect(range(page)).toHaveCount(0)
  else await expect(range(page)).toHaveText(shown)
}
const filter = (page: Page) =>
  page.getByRole('searchbox', { name: 'Filter rows' })
const columnsTrigger = (page: Page) =>
  page.getByRole('button', { name: 'Columns' })
const item = (page: Page, name: string) =>
  page.getByRole('menuitemcheckbox', { name })
const calls = (page: Page) => page.evaluate(() => window.calls)
const waves = (...n: number[]) => n.map((i) => `Wave ${i}`)

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('each sortable header says its sort state, and one that cannot sort says none', async ({
  page,
}) => {
  await mount(page, {
    defaultSort: { column: 'year', direction: 'descending' },
  })
  await expect(header(page, 'Year')).toHaveAttribute('aria-sort', 'descending')
  for (const name of ['Name', 'Country'])
    await expect(header(page, name)).toHaveAttribute('aria-sort', 'none')
  await expect(header(page, 'Id')).not.toHaveAttribute('aria-sort')
  await expect(headers(page)).toHaveText(['Name', 'Country', 'Year', 'Id'])
})

test('a click sorts a header ascending, then descending, numbers as numbers and names numerically; one that cannot sort does nothing', async ({
  page,
}) => {
  await mount(page)
  await expect(shownRows(page)).toHaveText(waves(1, 2, 3, 4, 5, 6, 7, 8, 9, 10))
  await header(page, 'Year').click()
  await expect(header(page, 'Year')).toHaveAttribute('aria-sort', 'ascending')
  await expect(shownRows(page)).toHaveText(
    waves(1, 8, 15, 22, 29, 2, 9, 16, 23, 30),
  )
  await header(page, 'Year').click()
  await expect(header(page, 'Year')).toHaveAttribute('aria-sort', 'descending')
  await expect(shownRows(page)).toHaveText(
    waves(7, 14, 21, 28, 6, 13, 20, 27, 5, 12),
  )
  await expect(grid(page)).toHaveAccessibleDescription(
    'sorted by column Year in descending order',
  )
  await header(page, 'Name').click()
  await expect(header(page, 'Year')).toHaveAttribute('aria-sort', 'none')
  await expect(shownRows(page)).toHaveText(waves(1, 2, 3, 4, 5, 6, 7, 8, 9, 10))
  await header(page, 'Id').click()
  await expect(header(page, 'Name')).toHaveAttribute('aria-sort', 'ascending')
  expect(await calls(page)).toEqual([
    ['sort', { column: 'year', direction: 'ascending' }],
    ['sort', { column: 'year', direction: 'descending' }],
    ['sort', { column: 'name', direction: 'ascending' }],
  ])
})

test('Tab stops at the filter, Columns, the grid once, the page size and each page button', async ({
  page,
  browserName,
}) => {
  await mount(page)
  // WebKit tabs to controls only with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab)
  await expect(filter(page)).toBeFocused()
  await page.keyboard.press(tab)
  await expect(columnsTrigger(page)).toBeFocused()
  await page.keyboard.press(tab)
  expect(
    await page.evaluate(() =>
      Boolean(document.activeElement!.closest('table')),
    ),
  ).toBe(true)
  for (const name of ['Rows per page', 'Previous page', 'Next page']) {
    await page.keyboard.press(tab)
    await expect(page.getByLabel(name, { exact: true })).toBeFocused()
  }
  await page.keyboard.press(tab)
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
})

test('arrow keys move among the cells and up to a header, where Enter sorts', async ({
  page,
}) => {
  await mount(page)
  await clickCell(page.getByRole('gridcell', { name: 'Perú' }).first())
  await page.keyboard.press('ArrowDown')
  await expect(
    page.getByRole('gridcell', { name: 'Kenya' }).first(),
  ).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(
    page.getByRole('gridcell', { name: '2002' }).first(),
  ).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(header(page, 'Country')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(header(page, 'Country')).toHaveAttribute(
    'aria-sort',
    'ascending',
  )
  await expect(shownRows(page).nth(1)).toHaveText('Wave 6')
})

test('the filter narrows the rows ignoring case and accents, reports the status, and returns to the first page', async ({
  page,
}) => {
  await mount(page)
  await filter(page).fill('PERU')
  await expect(shownRows(page)).toHaveText(waves(2, 7, 12, 17, 22, 27))
  await expectStatus(page, null, 6)
  await expect(count(page)).toHaveAttribute('role', 'status')
  await filter(page).fill('')
  await page.getByRole('button', { name: 'Next page' }).click()
  await page.getByRole('button', { name: 'Next page' }).click()
  await expectStatus(page, '21–30', 30)
  await filter(page).fill('wave 1')
  await expectStatus(page, '1–10', 11)
  expect(await calls(page)).toEqual([
    ['filter', 'PERU'],
    ['filter', ''],
    ['filter', 'wave 1'],
  ])
})

test('the filter’s visible label, above it, reads Filter rows, or the label it is given, and an empty label reads Filter rows', async ({
  page,
}) => {
  const label = page.locator('.mc-data-table-toolbar label')
  const above = () =>
    page.evaluate(() => {
      const box = (s: string) =>
        document
          .querySelector(`.mc-data-table-toolbar ${s}`)!
          .getBoundingClientRect()
      return box('label').bottom <= box('input').top
    })
  await mount(page)
  await expect(filter(page)).toBeVisible()
  await expect(label).toHaveText('Filter rows')
  expect(await above()).toBe(true)
  await mount(page, { filterLabel: '' })
  await expect(filter(page)).toBeVisible()
  await expect(label).toHaveText('Filter rows')
  await mount(page, { filterLabel: 'Filter surveys' })
  await expect(page.getByRole('searchbox')).toHaveCount(1)
  await expect(
    page.getByRole('searchbox', { name: 'Filter surveys' }),
  ).toBeVisible()
  await expect(label).toHaveText('Filter surveys')
  await expect(filter(page)).toHaveCount(0)
})

test('a labelled filter keeps the page from scrolling sideways at 375px, and axe passes in light and dark', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await mount(page, { filterLabel: 'Filter surveys' })
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
  ).toBe(false)
  await schemes(page, (scheme) => axe(page, scheme))
})

test('a filter that matches only a hidden column shows an EmptyState whose Clear filters restores the rows and focuses the input', async ({
  page,
}) => {
  await mount(page)
  await filter(page).fill('CC0')
  await expect(grid(page)).toContainText('No rows match “CC0”.')
  await expectStatus(page, null, 0)
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(filter(page)).toHaveValue('')
  await expect(filter(page)).toBeFocused()
  await expectStatus(page, '1–10', 30)
})

test('the column menu shows a hidden column in its place by keyboard, hides one by click, and keeps the last one', async ({
  page,
}) => {
  await mount(page)
  await columnsTrigger(page).focus()
  await page.keyboard.press('Enter')
  await expect(item(page, 'Licence')).toHaveAttribute('aria-checked', 'false')
  await page.keyboard.press('End')
  await page.keyboard.press('Space')
  await page.keyboard.press('Escape')
  await expect(headers(page)).toHaveText([
    'Name',
    'Country',
    'Year',
    'Id',
    'Licence',
  ])
  await columnsTrigger(page).click()
  await item(page, 'Country').click()
  await page.keyboard.press('Escape')
  await expect(headers(page)).toHaveText(['Name', 'Year', 'Id', 'Licence'])
  await columnsTrigger(page).click()
  await item(page, 'Country').click()
  await page.keyboard.press('Escape')
  await expect(headers(page)).toHaveText([
    'Name',
    'Country',
    'Year',
    'Id',
    'Licence',
  ])
  expect(await calls(page)).toEqual([
    ['columns', ['name', 'country', 'year', 'id', 'licence']],
    ['columns', ['name', 'year', 'id', 'licence']],
    ['columns', ['name', 'year', 'id', 'licence', 'country']],
  ])

  await mount(page, { visibleColumns: ['year'] })
  await columnsTrigger(page).click()
  await expect(item(page, 'Year')).toHaveAttribute('aria-disabled', 'true')
  await expect(item(page, 'Name')).not.toHaveAttribute('aria-disabled')
})

test('hiding the sorted column drops the sort, back to the given order', async ({
  page,
}) => {
  await mount(page, {
    defaultSort: { column: 'year', direction: 'descending' },
  })
  await columnsTrigger(page).click()
  await item(page, 'Year').click()
  await page.keyboard.press('Escape')
  await expect(shownRows(page)).toHaveText(waves(1, 2, 3, 4, 5, 6, 7, 8, 9, 10))
  await expect(grid(page).locator('[aria-sort="none"]')).toHaveCount(2)
  expect(await calls(page)).toEqual([
    ['columns', ['name', 'country', 'id']],
    ['sort', undefined],
  ])
})

test('Next and Previous turn pages; at an end the button is aria-disabled and keeps focus', async ({
  page,
}) => {
  await mount(page)
  const previous = page.getByRole('button', { name: 'Previous page' })
  const next = page.getByRole('button', { name: 'Next page' })
  await expect(previous).toHaveAttribute('aria-disabled', 'true')
  await next.focus()
  await page.keyboard.press('Enter')
  await expectStatus(page, '11–20', 30)
  await page.keyboard.press('Enter')
  await expectStatus(page, '21–30', 30)
  await expect(next).toHaveAttribute('aria-disabled', 'true')
  await expect(next).toBeFocused()
  await page.keyboard.press('Enter')
  await expectStatus(page, '21–30', 30)
  await expect(shownRows(page)).toHaveText(
    waves(21, 22, 23, 24, 25, 26, 27, 28, 29, 30),
  )
  await previous.click()
  await expectStatus(page, '11–20', 30)
})

test('a sort from a header returns to the first page and reports it', async ({
  page,
}) => {
  await mount(page, { columns: panelColumns }, ['page'])
  const next = page.getByRole('button', { name: 'Next page' })
  for (const sortBy of [
    () => header(page, 'Country').click(),
    () => header(page, 'Year').click(),
  ]) {
    await next.click()
    await next.click()
    await expectStatus(page, '21–30', 30)
    await sortBy()
    await expectStatus(page, '1–10', 30)
    expect((await calls(page)).slice(-2)).toEqual([
      ['sort', expect.anything()],
      ['page', 0],
    ])
  }
})

test('a new page size returns to the first page and reports it', async ({
  page,
}) => {
  await mount(page)
  await page.getByRole('button', { name: 'Next page' }).click()
  await page.getByLabel('Rows per page').selectOption('25')
  await expectStatus(page, '1–25', 30)
  expect(await calls(page)).toEqual([['size', 25]])
})

test('controlled, each interaction reports the new value and the table shows what it was given', async ({
  page,
}) => {
  await mount(page, {
    sort: { column: 'name', direction: 'descending' },
    filter: 'wave 1',
    pageSize: 10,
    visibleColumns: ['name', 'year'],
  })
  const given = waves(19, 18, 17, 16, 15, 14, 13, 12, 11, 10)
  await expect(shownRows(page)).toHaveText(given)
  await header(page, 'Year').click()
  await filter(page).fill('wave 2')
  await page.getByLabel('Rows per page').selectOption('25')
  await columnsTrigger(page).click()
  await item(page, 'Country').click()
  await page.keyboard.press('Escape')
  expect(await calls(page)).toEqual([
    ['sort', { column: 'year', direction: 'ascending' }],
    ['filter', 'wave 2'],
    ['size', 25],
    ['columns', ['name', 'year', 'country']],
  ])
  await expect(shownRows(page)).toHaveText(given)
  await expect(headers(page)).toHaveText(['Name', 'Year'])
  await expect(filter(page)).toHaveValue('wave 1')
  await expect(page.getByLabel('Rows per page')).toHaveValue('10')
})

test('loading shows LoadingState in a busy table, and `empty` spans every column', async ({
  page,
}) => {
  await mount(page, { rows: [], loading: true })
  await expect(page.locator('.mc-data-table')).toHaveAttribute(
    'aria-busy',
    'true',
  )
  await expect(grid(page).getByRole('status')).toHaveText('Loading')
  await expect(count(page)).toHaveText('')
  await mount(page, { rows: [], empty: 'No surveys yet.' })
  const cell = grid(page).locator('tbody td')
  await expect(cell).toHaveText('No surveys yet.')
  await expect(cell).toHaveAttribute('colspan', '4')
  await expect(page.locator('.mc-data-table')).not.toHaveAttribute('aria-busy')
})

test('at 320px the page does not scroll sideways; the table scrolls in its box', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await mount(page, {
    visibleColumns: ['name', 'country', 'year', 'id', 'licence'],
  })
  await expect(grid(page)).toBeVisible()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320)
  expect(
    await page
      .locator('.mc-data-table-scroll')
      .evaluate((el) => el.scrollWidth > el.clientWidth),
  ).toBe(true)
})

const ring = (page: Page) =>
  page.evaluate(() => {
    const s = getComputedStyle(document.activeElement!)
    return [s.outlineStyle, s.outlineWidth]
  })

/** Sets each scheme on the page and runs `check` in it. */
const schemes = async (
  page: Page,
  check: (scheme: string) => Promise<void>,
) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.evaluate(() => {
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
    })
    await check(scheme)
  }
}
const axe = async (page: Page, scheme: string, skip: string[] = []) => {
  // Firefox 159 crashes the tab when Playwright and the page both read an
  // element's ariaLabelledByElements, as the open Filters panel's dialog has
  // (Mozilla bug 2090055), so axe reads the attributes instead, as
  // review-desk.ts's expectAccessible does.
  if (page.context().browser()?.browserType().name() === 'firefox')
    await page.evaluate(() => {
      for (const prop of Object.getOwnPropertyNames(Element.prototype))
        if (/^aria\w+Elements?$/.test(prop))
          Object.defineProperty(Element.prototype, prop, {
            configurable: true,
            get: () => null,
          })
    })
  expect(
    (await new AxeBuilder({ page }).disableRules(skip).analyze()).violations,
    scheme,
  ).toEqual([])
}

test('before hydration, the table is a tab stop with the ring, and axe passes in light and dark, at 320px with the table scrolling in its box', async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await unhydrated(page, { visibleColumns: columns.map((c) => c.key) })
  expect(
    await page
      .locator('.mc-data-table-scroll')
      .evaluate((el) => el.scrollWidth > el.clientWidth),
  ).toBe(true)
  await columnsTrigger(page).focus()
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.keyboard.press(tab)
  // Firefox stops first on the scrolling box itself.
  if (browserName === 'firefox') await page.keyboard.press(tab)
  await expect(grid(page)).toBeFocused()
  expect(await ring(page)).toEqual(['solid', '2px'])
  await schemes(page, (scheme) => axe(page, scheme))
})

test('hydrated, axe passes in light and dark with the ring on a cell, a header and the page buttons', async ({
  page,
  browserName,
}) => {
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await mount(page)
  await schemes(page, async (scheme) => {
    await clickCell(page.getByRole('gridcell', { name: 'Chile' }).first())
    await page.keyboard.press('ArrowDown')
    expect(await ring(page), scheme).toEqual(['solid', '2px'])
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowUp')
    await expect(header(page, 'Country')).toBeFocused()
    expect(await ring(page), scheme).toEqual(['solid', '2px'])
    await axe(page, scheme)
    await page.getByLabel('Rows per page').focus()
    for (const name of ['Previous page', 'Next page']) {
      await page.keyboard.press(tab)
      await expect(page.getByRole('button', { name })).toBeFocused()
      expect(await ring(page), `${scheme} ${name}`).toEqual(['solid', '2px'])
    }
  })
})

test('axe passes with the column menu open, and with nothing matching, in light and dark', async ({
  page,
}) => {
  await mount(page)
  await schemes(page, async (scheme) => {
    await columnsTrigger(page).click()
    await expect(page.getByRole('menu')).toBeVisible()
    await landed(page)
    await axe(page, scheme)
    await page.keyboard.press('Escape')
    await landed(page)
    await filter(page).fill('nothing')
    await expect(grid(page)).toContainText('No rows match')
    await axe(page, scheme)
    await filter(page).fill('')
  })
})

test('the sorted column says it is sorted, and which way, in words', async ({
  page,
}) => {
  await mount(page, {
    defaultSort: { column: 'year', direction: 'descending' },
  })
  await expectSaidInWords(header(page, 'Year'), ['Year', 'sorted descending'])
  await header(page, 'Year').click()
  await expectSaidInWords(header(page, 'Year'), 'sorted ascending')
})

const panelColumns = facetColumns.map((c) =>
  c.key === 'name' ? { ...c, textFilter: true } : c,
)
const DESCRIPTION = 'Where the survey ran.'
const described = panelColumns.map((c) =>
  c.key === 'country' ? { ...c, description: DESCRIPTION } : c,
)
/** Clicks a cell and waits for the grid's own state to hold it, which an arrow needs. */
const clickCell = async (cell: Locator) => {
  await cell.click()
  await expect(cell).toBeFocused()
  await expect(cell).toHaveAttribute('data-focused', 'true')
}
const filtersButton = (page: Page) =>
  page.getByRole('button', { name: /^Filters/ })
const filters = (page: Page) => page.getByRole('dialog', { name: /^Filters/ })
/** A column's fieldset in the Filters panel. */
const fieldset = (page: Page, name: string) =>
  filters(page).getByRole('group', { name, exact: true })
const contains = (page: Page) =>
  fieldset(page, 'Name').getByRole('searchbox', { name: 'Contains' })
/** Opens the Filters panel by a click and waits for it to grow in whole. */
const openFilters = async (page: Page) => {
  await filtersButton(page).click()
  await expect(filters(page)).toBeVisible()
  await landed(page)
}
/** Closes the panel by Escape, focus back on its button. */
const closeFilters = async (page: Page) => {
  await page.keyboard.press('Escape')
  await expect(filters(page)).toHaveCount(0)
  await expect(filtersButton(page)).toBeFocused()
}
const value = (page: Page, name: string) =>
  page.getByRole('checkbox', { name, exact: true })
const chips = (page: Page) =>
  page.locator('.mc-data-table-active .mc-chip > span:first-child')
const box = (page: Page, name: string) =>
  page
    .locator('label.mc-data-table-check')
    .filter({
      has: page.getByRole('checkbox', { name: `Select ${name}`, exact: true }),
    })
    .locator('.mc-choice-input')
const row = (page: Page, name: string) =>
  grid(page)
    .getByRole('row')
    .filter({ has: page.getByText(name, { exact: true }) })
/** Mounts nothing, so the next mount is a new table. */
const unmount = (page: Page) =>
  page.evaluate(() => window.harness.mount(window.harness.h('div')))

test('a header press sorts; no header holds a button or opens a panel', async ({
  page,
}) => {
  await mount(page, { columns: described })
  await expect(
    grid(page).getByRole('columnheader').getByRole('button'),
  ).toHaveCount(0)
  await header(page, 'Country').click()
  await expect(header(page, 'Country')).toHaveAttribute(
    'aria-sort',
    'ascending',
  )
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(shownRows(page).first()).toHaveText('Wave 1')
  expect(await calls(page)).toEqual([
    ['sort', { column: 'country', direction: 'ascending' }],
  ])
})

test('the toolbar runs in serial order: the search, the filters slot, Filters, the count, Columns, ending in a hairline', async ({
  page,
}) => {
  await page.evaluate(
    ({ surveys, columns }) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(ui.DataTable<(typeof surveys.rows)[number]>, {
          ...surveys,
          columns,
          rowKey: (r) => r.id,
          filters: h(ui.Button, { variant: 'secondary' }, 'Stage'),
        }),
      )
    },
    { surveys, columns: panelColumns },
  )
  const xs = await Promise.all(
    [
      filter(page),
      page.getByRole('button', { name: 'Stage' }),
      filtersButton(page),
      count(page),
      columnsTrigger(page),
    ].map(async (l) => (await l.boundingBox())!.x),
  )
  expect([...xs].sort((a, b) => a - b)).toEqual(xs)
  await expect(page.locator('.mc-data-table-toolbar')).toHaveCSS(
    'border-bottom-style',
    'solid',
  )
})

test('the Filters button opens one panel that grows from it: a fieldset per filtering column, each value with its count, then Clear all', async ({
  page,
}) => {
  await mount(page, { columns: panelColumns })
  await expect(filtersButton(page)).toHaveAttribute('aria-haspopup', 'dialog')
  await openFilters(page)
  await expect(page.locator('.mc-popover.mc-grow')).toHaveCount(1)
  await expect(filters(page).getByRole('group')).toHaveCount(2)
  await expect(contains(page)).toBeVisible()
  const boxes = fieldset(page, 'Country').getByRole('checkbox')
  await expect(boxes).toHaveCount(5)
  for (const name of ['Chile', 'Ghana', 'Japan', 'Kenya', 'Perú'])
    await expect(value(page, name)).toHaveAccessibleDescription('6')
  const clear = filters(page).getByRole('button', { name: 'Clear all' })
  await expect(clear).toHaveAttribute('aria-disabled', 'true')
  await closeFilters(page)
  expect(await calls(page)).toEqual([])
})

test('a facet narrows from the panel by keyboard and by click, badges the button, reports, returns to the first page, and a prop holds a hidden column', async ({
  page,
}) => {
  await mount(
    page,
    { columns: facetColumns, defaultFacets: { licence: ['CC0'] } },
    ['facets', 'page'],
  )
  await expect(shownRows(page)).toHaveText(
    waves(2, 4, 6, 8, 10, 12, 14, 16, 18, 20),
  )
  await page.getByRole('button', { name: 'Next page' }).click()
  await expectStatus(page, '11–15', 15)
  await filtersButton(page).focus()
  await page.keyboard.press('Enter')
  await expect(filters(page)).toBeVisible()
  await value(page, 'Chile').focus()
  await page.keyboard.press('Space')
  await expect(value(page, 'Chile')).toBeChecked()
  await value(page, 'Perú').click()
  await closeFilters(page)
  await expect(filtersButton(page)).toHaveAccessibleName('Filters (2 on)')
  await expect(page.locator('.mc-data-table-badge')).toHaveText('2')
  await expectStatus(page, null, 6)
  await expect(shownRows(page).first()).toHaveText('Wave 2')
  await expect(headers(page)).not.toContainText(['Licence'])
  expect(await calls(page)).toEqual([
    ['page', 1],
    ['facets', { licence: ['CC0'], country: ['Chile'] }],
    ['page', 0],
    ['facets', { licence: ['CC0'], country: ['Chile', 'Perú'] }],
  ])
})

test('a facet value counts the rows that pass every other filter, so choosing Chile leaves Perú counted', async ({
  page,
}) => {
  await mount(page, { columns: panelColumns })
  await openFilters(page)
  await value(page, 'Chile').click()
  await expect(value(page, 'Perú')).toHaveAccessibleDescription('6')
  await expect(value(page, 'Chile')).toHaveAccessibleDescription('6')
  await contains(page).fill('wave 1')
  await expect(value(page, 'Chile')).toHaveAccessibleDescription('3')
  await expect(value(page, 'Perú')).toHaveAccessibleDescription('2')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await filter(page).fill('chile')
  await openFilters(page)
  await expect(value(page, 'Perú')).toHaveAccessibleDescription('0')
})

test('Contains narrows ignoring case and accents, returns to the first page, and reports; its first Escape empties it, the second closes the panel', async ({
  page,
}) => {
  await mount(page, { columns: panelColumns, defaultPage: 1 }, [
    'texts',
    'page',
  ])
  await expectStatus(page, '11–20', 30)
  await openFilters(page)
  await contains(page).fill('WAVE 2')
  await expectStatus(page, '1–10', 11)
  await page.keyboard.press('Escape')
  await expect(contains(page)).toHaveValue('')
  await expect(filters(page)).toBeVisible()
  await closeFilters(page)
  expect(await calls(page)).toEqual([
    ['texts', { name: 'WAVE 2' }],
    ['page', 0],
    ['texts', {}],
  ])
})

test('a facet lists eight values, then Show all, and a chosen value past the eighth stays listed', async ({
  page,
}) => {
  await mount(page, {
    columns: columns.map((c) => (c.key === 'name' ? { ...c, facet: true } : c)),
    defaultFacets: { name: ['Wave 9'] },
  })
  await openFilters(page)
  const boxes = fieldset(page, 'Name').getByRole('checkbox')
  // Waves 1 to 8, then the chosen Wave 9.
  await expect(boxes).toHaveCount(9)
  await expect(value(page, 'Wave 9')).toBeChecked()
  await filters(page).getByRole('button', { name: 'Show all 30' }).click()
  await expect(boxes).toHaveCount(30)
  await expect(
    filters(page).getByRole('button', { name: /Show all/ }),
  ).toHaveCount(0)
})

test('Clear all in the panel clears every column’s filter and keeps the search', async ({
  page,
}) => {
  await mount(
    page,
    {
      columns: panelColumns,
      defaultFilter: 'wave',
      defaultFacets: { country: ['Chile'] },
      defaultTextFilters: { name: '1' },
    },
    ['facets', 'texts'],
  )
  await openFilters(page)
  await filters(page).getByRole('button', { name: 'Clear all' }).click()
  await expect(value(page, 'Chile')).not.toBeChecked()
  await expect(contains(page)).toHaveValue('')
  await expect(filter(page)).toHaveValue('wave')
  expect(await calls(page)).toEqual([
    ['facets', {}],
    ['texts', {}],
  ])
})

test('while anything narrows the rows a chip names each filter and removes it; Clear all clears them all and focuses the search', async ({
  page,
}) => {
  await mount(
    page,
    {
      columns: panelColumns,
      defaultFilter: 'wave',
      defaultFacets: { country: ['Chile', 'Perú'] },
      defaultTextFilters: { name: '1' },
    },
    ['facets', 'texts'],
  )
  await expect(chips(page)).toHaveText([
    'Contains “wave”',
    'Name contains “1”',
    'Country: 2 values',
  ])
  await page
    .getByRole('button', { name: 'Remove Country: 2 values', exact: true })
    .click()
  await expect(chips(page)).toHaveCount(2)
  await expect(
    page.getByRole('button', { name: 'Remove Name contains “1”' }),
  ).toBeFocused()
  await page
    .locator('.mc-data-table-active')
    .getByRole('button', { name: 'Clear all' })
    .click()
  await expect(chips(page)).toHaveCount(0)
  await expect(filter(page)).toHaveValue('')
  await expect(filter(page)).toBeFocused()
  await expectStatus(page, '1–10', 30)
  expect(await calls(page)).toEqual([
    ['facets', {}],
    ['filter', ''],
    ['texts', {}],
  ])
})

test('nothing matching names the filters and offers Clear filters, which clears the search, a facet and a text filter, and focuses the search', async ({
  page,
}) => {
  await mount(
    page,
    {
      columns: panelColumns,
      defaultFacets: { country: ['Chile'] },
      defaultTextFilters: { name: 'wave' },
    },
    ['facets', 'texts'],
  )
  await filter(page).fill('Perú')
  await expect(grid(page)).toContainText(
    'No rows match “Perú” and Name containing “wave” and Country: Chile.',
  )
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(filter(page)).toHaveValue('')
  await expect(filter(page)).toBeFocused()
  await expect(chips(page)).toHaveCount(0)
  await expectStatus(page, '1–10', 30)
  expect((await calls(page)).slice(-3)).toEqual([
    ['filter', ''],
    ['facets', {}],
    ['texts', {}],
  ])
})

test('the count reads every row, or the rows that pass of every row, rolls as it changes, and is announced', async ({
  page,
}) => {
  await mount(page)
  await expect(count(page)).toHaveAttribute('role', 'status')
  await expect.poll(() => heard(count(page))).toBe('30 rows')
  await filter(page).fill('wave 1')
  // The digits roll: the old ones leave as the new ones enter.
  expect(
    await count(page).evaluate(
      (el) => el.getAnimations({ subtree: true }).length,
    ),
  ).toBeGreaterThan(0)
  await expect.poll(() => heard(count(page))).toBe('11 of 30 rows')
  await expect(count(page).locator('.mc-odometer')).toHaveCount(2)
  await page.evaluate(
    ({ surveys }) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(ui.DataTable<(typeof surveys.rows)[number]>, {
          ...surveys,
          rowKey: (r) => r.id,
          countLabel: (shown, total) =>
            shown === total
              ? `${total} surveys`
              : `${shown} of ${total} surveys`,
        }),
      )
    },
    { surveys },
  )
  await expect.poll(() => heard(count(page))).toBe('30 surveys')
  // A grouped number keeps its zeros, rolled and heard.
  await page.evaluate(
    ({ surveys }) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(ui.DataTable<(typeof surveys.rows)[number]>, {
          ...surveys,
          rowKey: (r) => r.id,
          countLabel: () => '1,024 surveys',
        }),
      )
    },
    { surveys },
  )
  await expect.poll(() => heard(count(page))).toBe('1,024 surveys')
  await expect(
    count(page).locator('.mc-odometer > .mc-visually-hidden').nth(1),
  ).toHaveText('024')
})

test('rows selected swap a selection bar into the toolbar’s box: by the pointer it fades, by Space it lands at once', async ({
  page,
}) => {
  await page.evaluate(
    ({ surveys }) => {
      const { ui, h, mount } = window.harness
      window.calls = []
      new Function(ui.displayScript)()
      return mount(
        h(ui.DataTable<(typeof surveys.rows)[number]>, {
          ...surveys,
          rowKey: (r) => r.id,
          selectable: true,
          selectionActions: (keys) =>
            h(
              ui.Button,
              { onClick: () => window.calls.push(['export', keys]) },
              'Export',
            ),
        }),
      )
    },
    { surveys },
  )
  const bar = page.locator('.mc-data-table-bar')
  const before = (await bar.boundingBox())!
  await box(page, 'Wave 1').click()
  expect(
    await bar.evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBeGreaterThan(0)
  await expectStatus(page, '1–10', 30, 1)
  await expect(
    page.getByRole('status').filter({ hasText: '1 selected' }),
  ).toHaveCount(1)
  await expect(filter(page)).toHaveCount(0)
  const after = (await bar.boundingBox())!
  expect(after.height).toBeCloseTo(before.height, 0)
  await page.getByRole('button', { name: 'Export' }).click()
  expect(await calls(page)).toEqual([['export', [0]]])
  await page.getByRole('button', { name: 'Clear selection' }).click()
  await expect(filter(page)).toBeFocused()
  // A click on a row selects it; the first Space takes it off, the second
  // puts it back, by the keyboard.
  await clickCell(page.getByRole('gridcell', { name: 'Perú' }).first())
  await page.keyboard.press('Space')
  await expectStatus(page, '1–10', 30)
  await page.keyboard.press('Space')
  await expectStatus(page, '1–10', 30, 1)
  await expectInstant(bar.locator('> *'))
  await page.getByRole('button', { name: 'Clear selection' }).click()
  await stops(page, async () => {
    await page.mouse.move(0, 0)
    await box(page, 'Wave 1').click()
    await expectFadeOnly(bar)
    await page.getByRole('button', { name: 'Clear selection' }).click()
    await expect(filter(page)).toBeFocused()
  })
})

test('with the whole page selected and more rows matching, Select all selects every row that passes', async ({
  page,
}) => {
  await mount(page, { selectable: true }, ['selected'])
  await clickCell(shownRows(page).first())
  await page.keyboard.press('Control+A')
  await page.keyboard.press('Meta+A')
  await expectStatus(page, '1–10', 30, 10)
  await page.getByRole('button', { name: 'Select all 30 rows' }).click()
  await expectStatus(page, '1–10', 30, 30)
  await expect(page.getByRole('button', { name: /Select all/ })).toHaveCount(0)
  // Select all adds to a selection made outside the filter.
  await unmount(page)
  await mount(
    page,
    { selectable: true, defaultSelected: [1], defaultFilter: 'wave 1' },
    ['selected'],
  )
  for (const name of await shownRows(page).allTextContents())
    await box(page, name).click()
  await page.getByRole('button', { name: 'Select all 11 rows' }).click()
  await expect
    .poll(() => heard(page.locator('.mc-data-table-picked')))
    .toBe('12 selected')
  await mount(page, { rows: rows.slice(0, 10), total: 30, selectable: true }, [
    'selected',
  ])
  await clickCell(shownRows(page).first())
  await page.keyboard.press('Control+A')
  await page.keyboard.press('Meta+A')
  // In server mode only an onSelectAll offers it.
  await expect(page.getByRole('button', { name: /Select all/ })).toHaveCount(0)
})

test('rows arriving after a load stagger in, once: never on a table rendered with rows, nor on a sort, a filter or a page', async ({
  page,
}) => {
  const rising = () =>
    grid(page)
      .locator('tbody tr')
      .evaluateAll((trs) => trs.flatMap((tr) => tr.getAnimations()).length)
  await mount(page)
  expect(await rising()).toBe(0)
  await unmount(page)
  await mount(page, { rows: [], loading: true })
  await mount(page)
  const { running, delays } = await grid(page)
    .locator('tbody tr')
    .evaluateAll((trs) => ({
      running: trs.flatMap((tr) => tr.getAnimations()).length,
      delays: trs.map((tr) => getComputedStyle(tr).animationDelay),
    }))
  expect(running).toBe(10)
  // The eighth onward start with the eighth.
  expect(new Set(delays.slice(7)).size).toBe(1)
  expect(new Set(delays.slice(0, 8)).size).toBe(8)
  await landed(page)
  await expect(grid(page).locator('tbody')).not.toHaveClass(/arriving/)
  await header(page, 'Year').click()
  expect(await rising()).toBe(0)
  await filter(page).fill('wave')
  expect(await rising()).toBe(0)
  await page.getByRole('button', { name: 'Next page' }).click()
  expect(await rising()).toBe(0)
  await filter(page).fill('nothing')
  await filter(page).fill('')
  expect(await rising()).toBe(0)
})

test('the stagger fades only under reduced motion, and lands at once after a key', async ({
  page,
}) => {
  const arrive = async () => {
    await unmount(page)
    await mount(page, { rows: [], loading: true })
    await mount(page)
  }
  await stops(page, async () => {
    await arrive()
    await expectFadeOnly(grid(page).locator('tbody tr'))
  })
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await page.keyboard.press('Shift')
  await page.keyboard.press('a')
  await arrive()
  await expectInstant(grid(page).locator('tbody tr'))
})

test('a table that fits its box lets the page scroll it, its header stuck to the viewport', async ({
  page,
}) => {
  await mount(page, { defaultPageSize: 25 })
  const scroller = page.locator('.mc-data-table-scroll')
  await expect(scroller).toHaveAttribute('data-fits', '')
  await expect(scroller).toHaveCSS('overflow-x', 'clip')
  await page.evaluate(() => {
    const body = document.querySelector('.mc-table tbody')!
    window.scrollTo(0, body.getBoundingClientRect().top + scrollY + 200)
  })
  await expect
    .poll(() =>
      header(page, 'Name').evaluate((th) => th.getBoundingClientRect().top),
    )
    .toBeCloseTo(0, 0)
})

test('a table that overflows scrolls in its box both ways, its header and its selection and row-header columns held, the column casting a shadow once scrolled', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await mount(page, {
    selectable: true,
    defaultPageSize: 25,
    visibleColumns: columns.map((c) => c.key),
  })
  const scroller = page.locator('.mc-data-table-scroll')
  await expect(scroller).not.toHaveAttribute('data-fits')
  // Where a scroll drives it, the held column's shadow shows only once
  // scrolled.
  const timeline = await page.evaluate(() =>
    CSS.supports('animation-timeline', 'scroll()'),
  )
  const shadow = () =>
    shownRows(page)
      .first()
      .evaluate((el) => Number(getComputedStyle(el, '::before').opacity))
  if (timeline) expect(await shadow()).toBe(0)
  await scroller.evaluate((el) => {
    el.scrollTop = 200
    el.scrollLeft = 200
  })
  if (timeline) await expect.poll(shadow).toBeGreaterThan(0)
  const top = (await scroller.boundingBox())!
  await expect
    .poll(async () => (await header(page, 'Name').boundingBox())!.y)
    .toBeCloseTo(top.y, 0)
  const lead = shownRows(page).nth(8)
  await expect
    .poll(async () => (await lead.boundingBox())!.x)
    .toBeCloseTo(top.x + 44, 0)
  const check = grid(page).locator('tbody td.mc-data-table-select').nth(8)
  await expect
    .poll(async () => (await check.boundingBox())!.x)
    .toBeCloseTo(top.x, 0)
})

test('a comfortable row is 44px tall and a compact one 2rem, each with its hairline; the compact checkbox keeps a 24px target', async ({
  page,
}) => {
  const tall = () =>
    grid(page)
      .locator('tbody tr')
      .first()
      .evaluate((tr) => Math.round(tr.getBoundingClientRect().height))
  await mount(page, { selectable: true })
  expect(await tall()).toBe(45)
  await mount(page, { selectable: true, density: 'compact' })
  expect(await tall()).toBe(33)
  const target = (await page
    .locator('tbody label.mc-data-table-check')
    .first()
    .boundingBox())!
  expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(24)
})

test('the pager reads its range and hides while every row fits on one page', async ({
  page,
}) => {
  await mount(page)
  await expect(range(page)).toHaveText('1–10')
  await expect(range(page)).not.toContainText('30')
  await mount(page, { rows: rows.slice(0, 8) })
  await expect(page.locator('.mc-pager')).toHaveCount(0)
  await expectStatus(page, null, 8)
})

test('refreshing, the rows stay, dimmed after a wait, under a running bar; a first load shows placeholder rows', async ({
  page,
}) => {
  await mount(page, { loading: true })
  await expect(shownRows(page)).toHaveCount(10)
  await expect(grid(page).locator('tbody')).toHaveClass(
    /mc-data-table-refreshing/,
  )
  await expect(page.locator('.mc-data-table-busy')).toHaveCount(1)
  await expect(page.locator('.mc-data-table')).toHaveAttribute(
    'aria-busy',
    'true',
  )
  await expect
    .poll(() =>
      grid(page)
        .locator('tbody tr')
        .first()
        .evaluate((tr) => getComputedStyle(tr).opacity),
    )
    .toBe('0.6')
  // The dim waits 300ms with the rows whole, after a key too: the wait is no
  // motion.
  const waits = () =>
    grid(page)
      .locator('tbody tr')
      .first()
      .evaluate((tr) => {
        const [dim] = tr.getAnimations()
        return {
          delay: dim!.effect!.getComputedTiming().delay,
          opacity: getComputedStyle(tr).opacity,
        }
      })
  const refresh = async () => {
    await unmount(page)
    await mount(page)
    await mount(page, { loading: true })
    const { delay, opacity } = await waits()
    expect(delay).toBeCloseTo(300, 6)
    expect(opacity).toBe('1')
  }
  await refresh()
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await page.keyboard.press('Shift')
  await page.keyboard.press('a')
  await refresh()
  // Stopped, the rows still dim and the bar stands still; a press leaves the
  // key's pace.
  await page.mouse.click(1, 1)
  await stops(page, async () => {
    await unmount(page)
    await mount(page)
    await mount(page, { loading: true })
    await expectFadeOnly(grid(page).locator('tbody tr').first())
    await expectFadeOnly(page.locator('.mc-data-table-busy'))
  })
  await mount(page, { rows: [], loading: true })
  await expect(page.locator('.mc-data-table-busy')).toHaveCount(0)
  await expect(grid(page).locator('.mc-loading-row')).toHaveCount(8)
})

test('an error with no rows fills the body with its retry; with rows, a notice over them says they are as last loaded, the toolbar still works', async ({
  page,
}) => {
  const failing = (held: boolean) =>
    page.evaluate(
      ({ surveys, held }) => {
        const { ui, h, mount } = window.harness
        window.calls = []
        return mount(
          h(ui.DataTable<(typeof surveys.rows)[number]>, {
            ...surveys,
            rows: held ? surveys.rows : [],
            rowKey: (r) => r.id,
            error: 'The index did not answer.',
            onRetry: () => window.calls.push(['retry']),
          }),
        )
      },
      { surveys, held },
    )
  await failing(false)
  const alert = page.getByRole('alert')
  await expect(grid(page).getByRole('alert')).toHaveText(
    /The index did not answer\./,
  )
  await alert.getByRole('button', { name: 'Try again' }).click()
  expect(await calls(page)).toEqual([['retry']])
  await failing(true)
  await expect(alert).toContainText('These rows are as they last loaded.')
  await expect(grid(page).getByRole('alert')).toHaveCount(0)
  await expect(shownRows(page)).toHaveCount(10)
  await filter(page).fill('wave 2')
  await expect(shownRows(page)).toHaveCount(10)
  await expectStatus(page, '1–10', 11)
})

test('a numeric number with no render is formatted in the locale, with the options given', async ({
  page,
}) => {
  await mount(page, {
    rows: [{ id: 1, name: 'Wave 1', country: 'Chile', year: 2001, n: 12345 }],
    columns: [
      { key: 'name', header: 'Name' },
      { key: 'year', header: 'Year', numeric: { useGrouping: false } },
      { key: 'n', header: 'Responses', numeric: true },
    ],
  })
  await expect(grid(page).getByRole('gridcell')).toHaveText(['2001', '12,345'])
})

test('controlled selected, facets and page show what they are given and only report', async ({
  page,
}) => {
  await mount(
    page,
    {
      columns: facetColumns,
      selectable: true,
      pageSize: 5,
      selected: [1],
      facets: { country: ['Chile'] },
      page: 1,
    },
    ['selected', 'facets', 'page'],
  )
  await expectStatus(page, '6–6', 6, 1)
  await expect(chips(page)).toHaveText(['Country: Chile'])
  await expect(shownRows(page)).toHaveText(waves(26))
  await box(page, 'Wave 26').click()
  await page.getByRole('button', { name: 'Previous page' }).click()
  await page.getByRole('button', { name: 'Remove Country: Chile' }).click()
  expect(await calls(page)).toEqual([
    ['selected', [1, 25]],
    ['page', 0],
    ['facets', {}],
    ['page', 0],
  ])
  await expectStatus(page, '6–6', 6, 1)
  await expect(shownRows(page)).toHaveText(waves(26))
})

test('given total, paging reports and the rows are unchanged; the search, a sort and the panel’s filters only report', async ({
  page,
}) => {
  const first = rows.slice(0, 10)
  await mount(page, { rows: first, total: 30, columns: panelColumns }, [
    'page',
    'facets',
    'texts',
  ])
  await expectStatus(page, '1–10', 30)
  await page.getByRole('button', { name: 'Next page' }).click()
  expect(await calls(page)).toEqual([['page', 1]])
  await expect(shownRows(page)).toHaveText(waves(1, 2, 3, 4, 5, 6, 7, 8, 9, 10))
  await mount(
    page,
    { rows: first, total: 30, columns: panelColumns, page: 1 },
    ['facets', 'texts'],
  )
  await expectStatus(page, '11–20', 30)
  await filter(page).fill('zzz')
  await header(page, 'Year').click()
  await openFilters(page)
  await value(page, 'Chile').click()
  await contains(page).fill('x')
  await expect(shownRows(page)).toHaveText(waves(1, 2, 3, 4, 5, 6, 7, 8, 9, 10))
  expect((await calls(page)).map((c) => c[0])).toEqual([
    'filter',
    'sort',
    'facets',
    'texts',
  ])
  expect((await calls(page)).at(-1)).toEqual(['texts', { name: 'x' }])
})

test('Tab stops at the search, Filters, Columns, the grid once, then the pager', async ({
  page,
  browserName,
}) => {
  await mount(page, { columns: facetColumns, selectable: true })
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.getByRole('link', { name: 'Before' }).focus()
  for (const target of [
    filter(page),
    filtersButton(page),
    columnsTrigger(page),
  ]) {
    await page.keyboard.press(tab)
    await expect(target).toBeFocused()
  }
  await page.keyboard.press(tab)
  expect(
    await page.evaluate(() =>
      Boolean(document.activeElement!.closest('table')),
    ),
  ).toBe(true)
  // WebKit's Alt+Tab goes on into a row's checkbox, which Tab leaves behind.
  if (browserName === 'webkit') {
    await page.keyboard.press(tab)
    await expect(
      page.locator('table input[type="checkbox"]:focus'),
    ).toHaveCount(1)
    return
  }
  await page.keyboard.press(tab)
  await expect(page.getByLabel('Rows per page', { exact: true })).toBeFocused()
})

/** Each axe check below is its own test: eight runs in one test took half the
 *  30s budget on a loaded WebKit, and a few held-back frames spent the rest. */
test('axe passes in light and dark with the Filters panel open and filters on', async ({
  page,
}) => {
  await mount(page, {
    columns: described,
    defaultFacets: { country: ['Chile'] },
  })
  await schemes(page, async (scheme) => {
    await openFilters(page)
    // `region` flags the portal that holds the open dialog outside the
    // page's landmarks, as in popover.spec.ts; the closed run checks it.
    await axe(page, scheme, ['region'])
    await page.keyboard.press('Escape')
    await landed(page)
    await expect(filters(page)).toHaveCount(0)
  })
})

test('axe passes in light and dark with rows selected and every panel closed', async ({
  page,
}) => {
  await mount(page, {
    columns: described,
    selectable: true,
    defaultSelected: [0, 1],
  })
  await landed(page)
  await schemes(page, (scheme) => axe(page, scheme))
})

test('axe passes in light and dark before hydration with selectable, a facet and its chip', async ({
  page,
}) => {
  await unhydrated(page, {
    columns: described,
    selectable: true,
    defaultFacets: { country: ['Chile'] },
  })
  await expect(chips(page)).toHaveText(['Country: Chile'])
  await expect(shownRows(page)).toHaveCount(6)
  await schemes(page, (scheme) => axe(page, scheme))
})

test('hiding a filtered column clears its filter; a filter given for a hidden column applies until Clear filters', async ({
  page,
}) => {
  await mount(
    page,
    { columns: panelColumns, defaultFacets: { country: ['Chile'] } },
    ['facets', 'texts'],
  )
  await columnsTrigger(page).click()
  await item(page, 'Country').click()
  await page.keyboard.press('Escape')
  await expect(headers(page)).toHaveText(['Name', 'Year', 'Id'])
  await expectStatus(page, '1–10', 30)
  expect((await calls(page)).at(-1)).toEqual(['facets', {}])
  await page.goto('/')
  await mount(page, {
    columns: panelColumns,
    defaultFacets: { licence: ['CC0'] },
  })
  await expectStatus(page, '1–10', 15)
  await filter(page).fill('zzz')
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expectStatus(page, '1–10', 30)
})

const reported = async (page: Page) =>
  (await calls(page)).filter((c) => c[0] !== 'columns')

test('hiding a filtered column returns to the first page and reports it after the cleared filter; hiding an unfiltered one keeps the page', async ({
  page,
}) => {
  const next = page.getByRole('button', { name: 'Next page' })
  await mount(
    page,
    { columns: panelColumns, defaultTextFilters: { name: 'Wave 1' } },
    ['page', 'texts'],
  )
  await next.click()
  await expectStatus(page, '11–11', 11)
  await columnsTrigger(page).click()
  await item(page, 'Year').click()
  await page.keyboard.press('Escape')
  await expectStatus(page, '11–11', 11)
  await columnsTrigger(page).click()
  await item(page, 'Name').click()
  await page.keyboard.press('Escape')
  await expectStatus(page, '1–10', 30)
  expect((await calls(page)).slice(-2)).toEqual([
    ['texts', {}],
    ['page', 0],
  ])
  await page.goto('/')
  await mount(
    page,
    {
      rows: rows.slice(0, 10),
      total: 30,
      columns: panelColumns,
      page: 1,
      defaultFacets: { country: ['Chile'] },
      defaultSort: { column: 'country', direction: 'ascending' },
    },
    ['page', 'facets'],
  )
  await columnsTrigger(page).click()
  await item(page, 'Year').click()
  await page.keyboard.press('Escape')
  expect(await reported(page)).toEqual([])
  await columnsTrigger(page).click()
  await item(page, 'Country').click()
  await page.keyboard.press('Escape')
  // Sorted and filtered, Country takes both with it and reports the page once.
  expect(await reported(page)).toEqual([
    ['sort', undefined],
    ['facets', {}],
    ['page', 0],
  ])
})

test('a described header is dotted, heard with its description, and shows it under itself on keyboard focus', async ({
  page,
}) => {
  await mount(page, { columns: described })
  const th = header(page, 'Country')
  await expect(th).toHaveClass(/mc-data-table-described/)
  await expect(th).toHaveAccessibleDescription(new RegExp(DESCRIPTION))
  await expect(th).toHaveAccessibleName('Country')
  const tip = th.locator('.mc-data-table-tip')
  await expect(tip).toHaveAttribute('aria-hidden', 'true')
  await expect(tip).toBeHidden()
  await clickCell(page.getByRole('gridcell', { name: 'Perú' }).first())
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(th).toBeFocused()
  await expect(tip).toBeVisible()
  await expect(tip).toHaveText(DESCRIPTION)
  // Under the pointer it shows after a rest; stopped, nothing in it moves.
  await stops(page, async () => {
    await mount(page, { columns: described })
    await header(page, 'Country').hover()
    const hovered = header(page, 'Country').locator('.mc-data-table-tip')
    const moving = await hovered.evaluate((el) =>
      el
        .getAnimations()
        .map((a) => (a as CSSTransition).transitionProperty)
        .filter((p) => p !== 'opacity' && p !== 'visibility'),
    )
    expect(moving).toEqual([])
    await expect(hovered).toBeVisible()
  })
})

test('served, the panel shows the counts given, none otherwise, and only reports', async ({
  page,
}) => {
  const first = rows.slice(0, 10)
  await mount(
    page,
    {
      rows: first,
      total: 30,
      columns: panelColumns.map((c) =>
        c.key === 'country' ? { ...c, facetCounts: { Chile: 6, Perú: 4 } } : c,
      ),
    },
    ['facets'],
  )
  await openFilters(page)
  await expect(value(page, 'Chile')).toHaveAccessibleDescription('6')
  await expect(value(page, 'Perú')).toHaveAccessibleDescription('4')
  await expect(value(page, 'Kenya')).not.toHaveAccessibleDescription(/\d/)
  await value(page, 'Perú').check()
  await expectStatus(page, '1–10', 30)
  expect(await calls(page)).toEqual([['facets', { country: ['Perú'] }]])
})

test('a held facet value outside the column’s options survives a toggle', async ({
  page,
}) => {
  await mount(
    page,
    {
      columns: facetColumns.map((c) =>
        c.key === 'country' ? { ...c, facet: ['Chile', 'Perú'] } : c,
      ),
      defaultFacets: { country: ['Kenya'] },
    },
    ['facets'],
  )
  await expectStatus(page, null, 6)
  await openFilters(page)
  await value(page, 'Chile').click()
  await expect(value(page, 'Kenya')).toHaveCount(0)
  expect(await calls(page)).toEqual([
    ['facets', { country: ['Chile', 'Kenya'] }],
  ])
  await value(page, 'Chile').click()
  expect((await calls(page)).at(-1)).toEqual(['facets', { country: ['Kenya'] }])
})

test('a numeric column aligns its header and its cells to the end in tabular numerals; the others stay at the start', async ({
  page,
}) => {
  await mount(page, {
    columns: columns.map((c) =>
      c.key === 'year'
        ? { ...c, numeric: true, description: 'The year it ran.' }
        : c.key === 'id'
          ? { ...c, numeric: true, sortable: true }
          : c,
    ),
  })
  const set = (cells: Locator) =>
    cells.evaluateAll((els) =>
      els.map((el) => {
        const c = getComputedStyle(el)
        return `${c.textAlign} ${c.fontVariantNumeric}`
      }),
    )
  const column = (n: number) => page.locator(`.mc-table tr > :nth-child(${n})`)
  for (const n of [3, 4])
    expect(new Set(await set(column(n)))).toEqual(new Set(['end tabular-nums']))
  expect(new Set(await set(column(1)))).toEqual(new Set(['start normal']))
  // The name ends where the digits do, its sort arrow in the end padding.
  const ends = await page.evaluate(() =>
    [3, 4].map((n) => {
      const head = document.querySelector(`.mc-table th:nth-child(${n})`)!
      const words = [...head.childNodes].find(
        (c) => c.nodeType === Node.TEXT_NODE && c.textContent!.trim(),
      )!
      const range = document.createRange()
      range.selectNodeContents(words)
      const cell = document.querySelector(`.mc-table td:nth-child(${n})`)!
      const digits = document.createRange()
      digits.selectNodeContents(cell)
      return [
        range.getBoundingClientRect().right,
        digits.getBoundingClientRect().right,
      ]
    }),
  )
  for (const [name, digits] of ends) expect(name).toBeCloseTo(digits!, 0)
})

test('onOpen opens a row by click and by Enter, a header still sorts, and the grid says so', async ({
  page,
}) => {
  await mount(page, {}, ['open'])
  await expect(grid(page)).toHaveAccessibleDescription(/Enter opens a row\./)
  await clickCell(page.getByRole('gridcell', { name: 'Perú' }).first())
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await header(page, 'Country').focus()
  await page.keyboard.press('Enter')
  await expect(header(page, 'Country')).toHaveAttribute(
    'aria-sort',
    'ascending',
  )
  await expect(grid(page)).toHaveAccessibleDescription(/Enter opens a row\./)
  expect(await calls(page)).toEqual([
    ['open', 1],
    ['open', 2],
    ['sort', { column: 'country', direction: 'ascending' }],
  ])
})

test('selecting: Space selects without opening, a checkbox toggles, Shift extends, Select all then Escape', async ({
  page,
}) => {
  await mount(page, { selectable: true }, ['selected'])
  await expect(grid(page)).toHaveAttribute('aria-multiselectable', 'true')
  await page.getByRole('gridcell', { name: 'Perú' }).first().click()
  await expectStatus(page, '1–10', 30, 1)
  await page.keyboard.press('Space')
  await expectStatus(page, '1–10', 30)
  await page.keyboard.press('Space')
  await expectStatus(page, '1–10', 30, 1)
  await box(page, 'Wave 5').click()
  await expectStatus(page, '1–10', 30, 2)
  await page.keyboard.press('Escape')
  await expectStatus(page, '1–10', 30)
  await clickCell(shownRows(page).first())
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')
  await expectStatus(page, '1–10', 30, 3)
  await page.keyboard.press('Shift+ArrowUp')
  await expectStatus(page, '1–10', 30, 2)
  await page.keyboard.press('Shift+ArrowDown')
  await expectStatus(page, '1–10', 30, 3)
  await row(page, 'Wave 6').click({ modifiers: ['Shift'] })
  await expectStatus(page, '1–10', 30, 6)
  // The select-all chord is Ctrl or Cmd by engine; the second press is a no-op.
  await page.keyboard.press('Control+A')
  await page.keyboard.press('Meta+A')
  await expectStatus(page, '1–10', 30, 10)
  await page.keyboard.press('Escape')
  await expectStatus(page, '1–10', 30)
  expect((await calls(page)).at(-1)).toEqual(['selected', []])
})

test('with onOpen and selectable, a click opens until a row is selected, then toggles', async ({
  page,
}) => {
  await mount(page, { selectable: true }, ['selected', 'open'])
  await expect(grid(page)).toHaveAccessibleDescription(
    /Enter opens a row while none is selected\./,
  )
  await page.getByRole('gridcell', { name: 'Perú' }).first().click()
  await box(page, 'Wave 4').click()
  await page.getByRole('gridcell', { name: 'Kenya' }).first().click()
  await expectStatus(page, '1–10', 30, 2)
  await page.keyboard.press('Enter')
  expect(await calls(page)).toEqual([
    ['open', 1],
    ['selected', [3]],
    ['selected', [3, 2]],
  ])
})

test('a controlled page past the end clamps, and Next and Previous report the page', async ({
  page,
}) => {
  await mount(page, { page: 9 }, ['page'])
  await expectStatus(page, '21–30', 30)
  await page.getByRole('button', { name: 'Previous page' }).click()
  expect(await calls(page)).toEqual([['page', 1]])
})

for (const scheme of ['light', 'dark'] as const)
  test(`a link in a cell is drawn as Prose draws one, and a Button link keeps its own look, in ${scheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      document.body.style.background = 'var(--mc-ground)'
      return mount(
        h(ui.DataTable<{ id: number; name: string }>, {
          label: 'Surveys',
          rows: [{ id: 1, name: 'Wave 1' }],
          rowKey: (r) => r.id,
          columns: [
            {
              key: 'name',
              header: 'Name',
              render: (r) => h('a', { href: '#wave' }, r.name),
            },
            {
              key: 'open',
              header: 'Open',
              render: () => h(ui.Button, { href: '#open' }, 'Open'),
            },
          ],
        }),
      )
    })
    await expectProseLink(page.locator('a[href="#wave"]'))
    await expect(page.locator('a[href="#open"]')).not.toHaveCSS(
      'text-decoration-line',
      'underline',
    )
  })
