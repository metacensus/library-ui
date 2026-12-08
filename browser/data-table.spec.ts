import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { DataTable } from '@metacensus/library-ui'
import { expectSaidInWords } from './rules/words'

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
    ? { ...c, facet: true }
    : c.key === 'licence'
      ? { ...c, facet: ['CC BY', 'CC0'] }
      : c,
)

type Also = 'facets' | 'selected' | 'page' | 'open'

/** Mounts Surveys with `props` between two links, each change logged to
 *  `window.calls`, and those of `also` too. */
const mount = (page: Page, props: object = {}, also: Also[] = []) =>
  page.evaluate(
    ({ surveys, props, also }) => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      const log = (name: string) => (v: unknown) => calls.push([name, v])
      const extra = {
        facets: { onFacetsChange: log('facets') },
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
const status = (page: Page) => page.locator('.mc-pager-status')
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
  await page.getByRole('gridcell', { name: 'Perú' }).first().click()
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
  await expect(status(page)).toHaveText('Rows 1–6 of 6')
  await expect(status(page)).toHaveAttribute('role', 'status')
  await filter(page).fill('')
  await page.getByRole('button', { name: 'Next page' }).click()
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(status(page)).toHaveText('Rows 21–30 of 30')
  await filter(page).fill('wave 1')
  await expect(status(page)).toHaveText('Rows 1–10 of 11')
  expect(await calls(page)).toEqual([
    ['filter', 'PERU'],
    ['filter', ''],
    ['filter', 'wave 1'],
  ])
})

test('the filter reads Filter rows, or the label it is given, and an empty label reads Filter rows', async ({
  page,
}) => {
  await mount(page)
  await expect(filter(page)).toBeVisible()
  await mount(page, { filterLabel: '' })
  await expect(filter(page)).toBeVisible()
  await mount(page, { filterLabel: 'Filter surveys' })
  await expect(page.getByRole('searchbox')).toHaveCount(1)
  await expect(
    page.getByRole('searchbox', { name: 'Filter surveys' }),
  ).toBeVisible()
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

test('a filter that matches only a hidden column shows an EmptyState whose Clear filter restores the rows and focuses the input', async ({
  page,
}) => {
  await mount(page)
  await filter(page).fill('CC0')
  await expect(grid(page)).toContainText('No rows match “CC0”.')
  await expect(status(page)).toHaveText('No rows')
  await page.getByRole('button', { name: 'Clear filter' }).click()
  await expect(filter(page)).toHaveValue('')
  await expect(filter(page)).toBeFocused()
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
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
  await expect(status(page)).toHaveText('Rows 11–20 of 30')
  await page.keyboard.press('Enter')
  await expect(status(page)).toHaveText('Rows 21–30 of 30')
  await expect(next).toHaveAttribute('aria-disabled', 'true')
  await expect(next).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(status(page)).toHaveText('Rows 21–30 of 30')
  await expect(shownRows(page)).toHaveText(
    waves(21, 22, 23, 24, 25, 26, 27, 28, 29, 30),
  )
  await previous.click()
  await expect(status(page)).toHaveText('Rows 11–20 of 30')
})

test('a new page size returns to the first page and reports it', async ({
  page,
}) => {
  await mount(page)
  await page.getByRole('button', { name: 'Next page' }).click()
  await page.getByLabel('Rows per page').selectOption('25')
  await expect(status(page)).toHaveText('Rows 1–25 of 30')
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
  await mount(page, { loading: true })
  await expect(page.locator('.mc-data-table')).toHaveAttribute(
    'aria-busy',
    'true',
  )
  await expect(grid(page).getByRole('status')).toHaveText('Loading')
  await expect(status(page)).toHaveText('')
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
const axe = async (page: Page, scheme: string) =>
  expect((await new AxeBuilder({ page }).analyze()).violations, scheme).toEqual(
    [],
  )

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
    await page.getByRole('gridcell', { name: 'Chile' }).first().click()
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
    await axe(page, scheme)
    await page.keyboard.press('Escape')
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

const facetTrigger = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name })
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

test('a facet narrows by keyboard and by click, reports, shows its count, returns to the first page, and holds a hidden column', async ({
  page,
}) => {
  await mount(page, { columns: facetColumns }, ['facets', 'page'])
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(status(page)).toHaveText('Rows 11–20 of 30')
  await facetTrigger(page, 'Country').focus()
  await page.keyboard.press('Enter')
  await expect(item(page, 'Chile')).toBeVisible()
  await page.keyboard.press('Space')
  await expect(page.getByRole('menuitemcheckbox')).toHaveText([
    'Chile',
    'Ghana',
    'Japan',
    'Kenya',
    'Perú',
  ])
  await expect(item(page, 'Chile')).toHaveAttribute('aria-checked', 'true')
  await item(page, 'Perú').click()
  await page.keyboard.press('Escape')
  await expect(facetTrigger(page, 'Country (2)')).toBeVisible()
  await expect(status(page)).toHaveText('Rows 1–10 of 12')
  await expect(shownRows(page).first()).toHaveText('Wave 1')
  await facetTrigger(page, 'Licence').click()
  await item(page, 'CC0').click()
  await page.keyboard.press('Escape')
  await expect(headers(page)).not.toContainText(['Licence'])
  await expect(shownRows(page)).toHaveText(waves(2, 6, 12, 16, 22, 26))
  expect(await calls(page)).toEqual([
    ['page', 1],
    ['facets', { country: ['Chile'] }],
    ['page', 0],
    ['facets', { country: ['Chile', 'Perú'] }],
    ['facets', { country: ['Chile', 'Perú'], licence: ['CC0'] }],
  ])
})

test('a facet and a filter that match nothing show Clear filters, which clears both and focuses the filter', async ({
  page,
}) => {
  await mount(page, { columns: facetColumns }, ['facets'])
  await facetTrigger(page, 'Country').click()
  await item(page, 'Chile').click()
  await page.keyboard.press('Escape')
  await filter(page).fill('Perú')
  await expect(grid(page)).toContainText('No rows match the filters.')
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(filter(page)).toHaveValue('')
  await expect(filter(page)).toBeFocused()
  await expect(facetTrigger(page, 'Country')).toBeVisible()
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
  expect((await calls(page)).at(-1)).toEqual(['facets', {}])
})

test('onOpen opens a row by click and by Enter, a header still sorts, and the grid says so', async ({
  page,
}) => {
  await mount(page, {}, ['open'])
  await expect(grid(page)).toHaveAccessibleDescription(/Enter opens a row\./)
  await page.getByRole('gridcell', { name: 'Perú' }).first().click()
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
  await expect(status(page)).toHaveText('Rows 1–10 of 30, 1 selected')
  await page.keyboard.press('Space')
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
  await page.keyboard.press('Space')
  await expect(status(page)).toHaveText('Rows 1–10 of 30, 1 selected')
  await box(page, 'Wave 5').click()
  await expect(status(page)).toHaveText('Rows 1–10 of 30, 2 selected')
  await page.keyboard.press('Escape')
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
  await shownRows(page).first().click()
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')
  await expect(status(page)).toHaveText('Rows 1–10 of 30, 3 selected')
  await page.keyboard.press('Shift+ArrowUp')
  await expect(status(page)).toHaveText('Rows 1–10 of 30, 2 selected')
  await page.keyboard.press('Shift+ArrowDown')
  await expect(status(page)).toHaveText('Rows 1–10 of 30, 3 selected')
  await row(page, 'Wave 6').click({ modifiers: ['Shift'] })
  await expect(status(page)).toHaveText('Rows 1–10 of 30, 6 selected')
  // The select-all chord is Ctrl or Cmd by engine; the second press is a no-op.
  await page.keyboard.press('Control+A')
  await page.keyboard.press('Meta+A')
  await expect(status(page)).toHaveText('Rows 1–10 of 30, 10 selected')
  await page.keyboard.press('Escape')
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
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
  await expect(status(page)).toHaveText('Rows 1–10 of 30, 2 selected')
  await page.keyboard.press('Enter')
  expect(await calls(page)).toEqual([
    ['open', 1],
    ['selected', [3]],
    ['selected', [3, 2]],
  ])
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
  await expect(status(page)).toHaveText('Rows 6–6 of 6, 1 selected')
  await expect(facetTrigger(page, 'Country (1)')).toBeVisible()
  await expect(shownRows(page)).toHaveText(waves(26))
  await box(page, 'Wave 26').click()
  await page.getByRole('button', { name: 'Previous page' }).click()
  await facetTrigger(page, 'Country').click()
  await item(page, 'Perú').click()
  await page.keyboard.press('Escape')
  expect(await calls(page)).toEqual([
    ['selected', [1, 25]],
    ['page', 0],
    ['facets', { country: ['Chile', 'Perú'] }],
    ['page', 0],
  ])
  await expect(status(page)).toHaveText('Rows 6–6 of 6, 1 selected')
  await expect(shownRows(page)).toHaveText(waves(26))
})

test('a controlled page past the end clamps, and Next and Previous report the page', async ({
  page,
}) => {
  await mount(page, { page: 9 }, ['page'])
  await expect(status(page)).toHaveText('Rows 21–30 of 30')
  await page.getByRole('button', { name: 'Previous page' }).click()
  expect(await calls(page)).toEqual([['page', 1]])
})

test('given total, paging reports and the rows are unchanged; filter, sort and a facet only report', async ({
  page,
}) => {
  const first = rows.slice(0, 10)
  await mount(page, { rows: first, total: 30, columns: facetColumns }, [
    'page',
    'facets',
  ])
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
  await page.getByRole('button', { name: 'Next page' }).click()
  expect(await calls(page)).toEqual([['page', 1]])
  await expect(shownRows(page)).toHaveText(waves(1, 2, 3, 4, 5, 6, 7, 8, 9, 10))
  await mount(
    page,
    { rows: first, total: 30, columns: facetColumns, page: 1 },
    ['facets'],
  )
  await expect(status(page)).toHaveText('Rows 11–20 of 30')
  await filter(page).fill('zzz')
  await header(page, 'Year').click()
  await facetTrigger(page, 'Country').click()
  await item(page, 'Chile').click()
  await page.keyboard.press('Escape')
  await expect(shownRows(page)).toHaveText(waves(1, 2, 3, 4, 5, 6, 7, 8, 9, 10))
  expect((await calls(page)).map((c) => c[0])).toEqual([
    'filter',
    'sort',
    'facets',
  ])
})

test('Tab stops at the filter, each facet, Columns, the grid once, then the pager', async ({
  page,
  browserName,
}) => {
  await mount(page, { columns: facetColumns, selectable: true })
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.getByRole('link', { name: 'Before' }).focus()
  for (const target of [
    filter(page),
    facetTrigger(page, 'Country'),
    facetTrigger(page, 'Licence'),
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

test('axe passes in light and dark with a facet menu open, rows selected, and before hydration with selectable and a facet', async ({
  page,
}) => {
  await mount(page, {
    columns: facetColumns,
    selectable: true,
    defaultSelected: [0, 1],
  })
  await schemes(page, async (scheme) => {
    await facetTrigger(page, 'Country').click()
    await expect(page.getByRole('menu')).toBeVisible()
    await axe(page, scheme)
    await page.keyboard.press('Escape')
    await axe(page, scheme)
  })
  await unhydrated(page, {
    columns: facetColumns,
    selectable: true,
    defaultSelected: [0],
  })
  await schemes(page, (scheme) => axe(page, scheme))
})
