import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { DataTable } from '@metacensus/library-ui'
import { faded } from './rules/fade'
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

type Also =
  | 'facets'
  | 'texts'
  | 'selected'
  | 'page'
  | 'open'
  | 'detail'
  | 'nested'
  | 'actions'
  | 'ranked'
  | 'compact'
  | 'moving'
  | 'fitted'
  | 'fittedDetail'

/** Mounts Surveys with `props` between two links, each change logged to
 *  `window.calls`, and those of `also` too. */
const mount = async (page: Page, props: object = {}, also: Also[] = []) => {
  await page.evaluate(
    ({ surveys, props, also }) => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      const log = (name: string) => (v: unknown) => calls.push([name, v])
      const fit = [
        { key: 'name', header: 'Name', sortable: true },
        {
          key: 'country',
          header: 'Country',
          sortable: true,
          facet: true,
          hideBelow: 40,
        },
        {
          key: 'year',
          header: 'Year',
          sortable: true,
          description: 'Year of fieldwork.',
        },
        {
          key: 'id',
          header: 'Id',
          render: (_: unknown, table: { shown: ReadonlySet<string> }) =>
            table.shown.has('country') ? 'with' : 'without',
        },
        {
          key: 'licence',
          header: 'Licence',
          hidden: true,
          facet: ['CC BY', 'CC0'],
        },
      ]
      const extra = {
        facets: { onFacetsChange: log('facets') },
        texts: { onTextFiltersChange: log('texts') },
        selected: { onSelectedChange: log('selected') },
        page: { onPageChange: log('page') },
        open: { onOpen: (r: { id: number }) => calls.push(['open', r.id]) },
        // Country leaves a table under 40rem wide; Id says whether it is drawn.
        fitted: { columns: fit },
        fittedDetail: {
          columns: fit,
          detail: (r: { id: number }, table: { shown: ReadonlySet<string> }) =>
            r.id % 2
              ? h(
                  'p',
                  null,
                  table.shown.has('country') ? 'Detail with' : 'Detail without',
                )
              : null,
        },
        actions: {
          actions: (shown: { id: number; name: string }[]) =>
            h(
              ui.Button,
              { onClick: () => calls.push(['act', shown.length]) },
              `Shown: ${shown.length}, first ${shown[0]?.name ?? 'none'}`,
            ),
        },
        // The nested table of `nested` is compact.
        compact: {},
        // Opening a row makes it current, by rendering the table again.
        moving: {
          onOpen: (r: { id: number }) => {
            calls.push(['open', r.id])
            void render({ current: r.id })
          },
        },
        // CC0 ranks before CC BY, against their text order.
        ranked: {
          columns: [
            { key: 'name', header: 'Name' },
            {
              key: 'licence',
              header: 'Licence',
              sortable: true,
              sortValue: (r: { licence: string }) =>
                r.licence === 'CC0' ? 0 : 1,
            },
          ],
        },
        nested: {
          detail: (r: { id: number; name: string }) =>
            r.id % 2
              ? h(ui.DataTable<{ id: number; name: string; place: string }>, {
                  ...(also.includes('compact') ? { density: 'compact' } : {}),
                  label: `Sites of ${r.name}`,
                  rows: ['Dune', 'Fen', 'Ridge'].map((place, id) => ({
                    id,
                    name: `Plot ${id + 1}`,
                    place,
                  })),
                  columns: [
                    { key: 'name', header: 'Name' },
                    { key: 'place', header: 'Place' },
                  ],
                  rowKey: (site) => site.id,
                })
              : null,
        },
        detail: {
          onExpandedChange: log('expanded'),
          detail: (r: { id: number; name: string }) =>
            r.id % 2 ? h('p', null, `Detail of ${r.name}`) : null,
          columns: [
            ...surveys.columns,
            {
              key: 'act',
              header: 'Action',
              render: (r: { id: number; name: string }) =>
                h(
                  ui.Button,
                  { onClick: () => calls.push(['act', r.id]) },
                  `Act ${r.name}`,
                ),
            },
            {
              key: 'pick',
              header: 'Pick',
              render: (r: { id: number; name: string }) =>
                h(ui.Checkbox, {
                  label: `Pick ${r.name}`,
                  onChange: () => calls.push(['pick', r.id]),
                }),
            },
          ],
        },
      }
      const render = (more: object = {}) =>
        mount(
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
              ...more,
            }),
            h('a', { href: '#' }, 'After'),
          ),
        )
      return render()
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
  await expect(filter(page)).toHaveAttribute('placeholder', 'Filter rows')
  await mount(page, { filterLabel: '' })
  await expect(filter(page)).toBeVisible()
  await mount(page, { filterLabel: 'Filter surveys' })
  await expect(page.getByRole('searchbox')).toHaveCount(1)
  await expect(
    page.getByRole('searchbox', { name: 'Filter surveys' }),
  ).toBeVisible()
  await expect(
    page.getByRole('searchbox', { name: 'Filter surveys' }),
  ).toHaveAttribute('placeholder', 'Filter surveys')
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

test('a sort from a panel or a header returns to the first page and reports it', async ({
  page,
}) => {
  await mount(page, { columns: panelColumns }, ['page'])
  const next = page.getByRole('button', { name: 'Next page' })
  for (const sortBy of [
    async () => {
      await columnButton(page, 'Country').click()
      await panel(page, 'Country').getByText('Descending').click()
      await dismiss(page)
    },
    () => header(page, 'Year').click(),
  ]) {
    await next.click()
    await next.click()
    await expect(status(page)).toHaveText('Rows 21–30 of 30')
    await sortBy()
    await expect(status(page)).toHaveText('Rows 1–10 of 30')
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
    columns: columns.map((c) =>
      c.key === 'name'
        ? { ...c, header: 'Name of the survey wave, in full' }
        : c,
    ),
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
const axe = async (page: Page, scheme: string, skip: string[] = []) =>
  expect(
    (await new AxeBuilder({ page }).disableRules(skip).analyze()).violations,
    scheme,
  ).toEqual([])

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
    // axe reads the colour of a panel mid-fade as low contrast.
    await page.waitForFunction(() => document.getAnimations().length === 0)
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

const panelColumns = facetColumns.map((c) =>
  c.key === 'name' ? { ...c, textFilter: true } : c,
)
const DESCRIPTION = 'Where the survey ran.'
const described = panelColumns.map((c) =>
  c.key === 'country' ? { ...c, description: DESCRIPTION } : c,
)
const columnButton = (page: Page, name: string) =>
  grid(page).getByRole('columnheader').getByRole('button', { name })
/** Clicks a cell and waits for the grid's own state to hold it, which an arrow needs. */
const clickCell = async (cell: Locator) => {
  await cell.click()
  await expect(cell).toBeFocused()
  await expect(cell).toHaveAttribute('data-focused', 'true')
}
/** Focuses a column's header button as a keyboard user does: from a cell
 *  below it, by arrow. A Tab or a script's focus lands on the grid, not there. */
const reach = async (page: Page, name: string) => {
  const at = await headers(page)
    .filter({ has: page.getByRole('button', { name }) })
    .evaluate((th) => (th as HTMLTableCellElement).cellIndex)
  const cell = grid(page)
    .locator('tbody tr')
    .first()
    .locator('[role="gridcell"], [role="rowheader"]')
    .nth(at)
  await clickCell(cell)
  await page.keyboard.press('ArrowUp')
  await expect(columnButton(page, name)).toBeFocused()
}
/** Tabs through an open panel until `target` has focus: Sort comes first. */
const tabTo = async (page: Page, target: Locator) => {
  for (let i = 0; i < 4; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return
    await page.keyboard.press('Tab')
  }
  await expect(target).toBeFocused()
}
/** Waits for the page's next animation frame, in which React Aria returns
 *  focus to a closed panel's header button. Headless WebKit on a loaded Linux
 *  host can hold frames back for longer than an assertion waits. */
const nextFrame = (page: Page) =>
  page.evaluate(() => new Promise((done) => requestAnimationFrame(done)))
/** Closes the open panel by a click outside it, then waits for the focus to return to its header button. */
const dismiss = async (page: Page) => {
  await page.mouse.click(1, 1)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await nextFrame(page)
  await expect(
    grid(page).getByRole('columnheader').locator('button:focus'),
  ).toHaveCount(1)
}
const panel = (page: Page, name: string) =>
  page.getByRole('dialog', { name, exact: true })
const value = (page: Page, name: string) =>
  page.getByRole('checkbox', { name, exact: true })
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

test('a facet narrows from its header by keyboard and by click, reports, shows its count, returns to the first page, and a prop holds a hidden column', async ({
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
  await expect(status(page)).toHaveText('Rows 11–15 of 15')
  await reach(page, 'Country')
  await page.keyboard.press('Enter')
  await expect(panel(page, 'Country')).toBeVisible()
  await tabTo(page, value(page, 'Chile'))
  await page.keyboard.press('Space')
  await expect(value(page, 'Chile')).toBeChecked()
  await expect(panel(page, 'Country').getByRole('checkbox')).toHaveCount(5)
  await value(page, 'Perú').click()
  await page.keyboard.press('Escape')
  await nextFrame(page)
  await expect(columnButton(page, 'Country')).toBeFocused()
  await expect(columnButton(page, 'Country')).toHaveAccessibleName(
    'Country, filtered',
  )
  await expect(columnButton(page, 'Country')).toHaveText('Country2, filtered')
  await expect(status(page)).toHaveText('Rows 1–6 of 6')
  await expect(shownRows(page).first()).toHaveText('Wave 2')
  await expect(headers(page)).not.toContainText(['Licence'])
  expect(await calls(page)).toEqual([
    ['page', 1],
    ['facets', { licence: ['CC0'], country: ['Chile'] }],
    ['page', 0],
    ['facets', { licence: ['CC0'], country: ['Chile', 'Perú'] }],
  ])
})

test('a facet and a filter that match nothing show Clear filters, which clears the search, a facet and a text filter, and focuses the filter', async ({
  page,
}) => {
  await mount(page, { columns: panelColumns }, ['facets', 'texts'])
  await columnButton(page, 'Country').click()
  await value(page, 'Chile').click()
  await page.keyboard.press('Escape')
  await columnButton(page, 'Name').click()
  await panel(page, 'Name')
    .getByRole('searchbox', { name: 'Contains' })
    .fill('wave')
  await dismiss(page)
  await filter(page).fill('Perú')
  await expect(grid(page)).toContainText('No rows match the filters.')
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(filter(page)).toHaveValue('')
  await expect(filter(page)).toBeFocused()
  await expect(columnButton(page, 'Country')).toHaveAccessibleName('Country')
  await expect(columnButton(page, 'Name')).toHaveAccessibleName('Name')
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
  expect((await calls(page)).slice(-3)).toEqual([
    ['filter', ''],
    ['facets', {}],
    ['texts', {}],
  ])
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
  await expect(status(page)).toHaveText('Rows 1–10 of 30, 1 selected')
  await page.keyboard.press('Space')
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
  await page.keyboard.press('Space')
  await expect(status(page)).toHaveText('Rows 1–10 of 30, 1 selected')
  await box(page, 'Wave 5').click()
  await expect(status(page)).toHaveText('Rows 1–10 of 30, 2 selected')
  await page.keyboard.press('Escape')
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
  await clickCell(shownRows(page).first())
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
  await expect(columnButton(page, 'Country')).toHaveAccessibleName(
    'Country, filtered',
  )
  await expect(shownRows(page)).toHaveText(waves(26))
  await box(page, 'Wave 26').click()
  await page.getByRole('button', { name: 'Previous page' }).click()
  await columnButton(page, 'Country').click()
  await value(page, 'Perú').click()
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
  await mount(page, { rows: first, total: 30, columns: panelColumns }, [
    'page',
    'facets',
    'texts',
  ])
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
  await page.getByRole('button', { name: 'Next page' }).click()
  expect(await calls(page)).toEqual([['page', 1]])
  await expect(shownRows(page)).toHaveText(waves(1, 2, 3, 4, 5, 6, 7, 8, 9, 10))
  await mount(
    page,
    { rows: first, total: 30, columns: panelColumns, page: 1 },
    ['facets', 'texts'],
  )
  await expect(status(page)).toHaveText('Rows 11–20 of 30')
  await filter(page).fill('zzz')
  await header(page, 'Year').click()
  await columnButton(page, 'Country').click()
  await value(page, 'Chile').click()
  await page.keyboard.press('Escape')
  await columnButton(page, 'Name').click()
  await panel(page, 'Name')
    .getByRole('searchbox', { name: 'Contains' })
    .fill('x')
  await dismiss(page)
  await expect(shownRows(page)).toHaveText(waves(1, 2, 3, 4, 5, 6, 7, 8, 9, 10))
  expect((await calls(page)).map((c) => c[0])).toEqual([
    'filter',
    'sort',
    'facets',
    'texts',
  ])
  expect((await calls(page)).at(-1)).toEqual(['texts', { name: 'x' }])
})

test('Tab stops at the filter, Columns, the grid once, then the pager', async ({
  page,
  browserName,
}) => {
  await mount(page, { columns: facetColumns, selectable: true })
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.getByRole('link', { name: 'Before' }).focus()
  for (const target of [filter(page), columnsTrigger(page)]) {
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
const selected = {
  columns: described,
  selectable: true,
  defaultSelected: [0, 1],
}

for (const name of ['Country', 'Name']) {
  test(`axe passes in light and dark with the ${name} column panel open and rows selected`, async ({
    page,
  }) => {
    await mount(page, selected)
    await schemes(page, async (scheme) => {
      await columnButton(page, name).click()
      await expect(panel(page, name)).toBeVisible()
      await faded(page)
      // `region` flags the portal that holds the open dialog outside the
      // page's landmarks, as in popover.spec.ts; the closed run checks it.
      await axe(page, scheme, ['region'])
      await page.keyboard.press('Escape')
      await expect(panel(page, name)).toBeHidden()
    })
  })
}

test('axe passes in light and dark with rows selected and every panel closed', async ({
  page,
}) => {
  await mount(page, selected)
  await schemes(page, (scheme) => axe(page, scheme))
})

test('axe passes in light and dark before hydration with selectable and a facet', async ({
  page,
}) => {
  await unhydrated(page, {
    columns: described,
    selectable: true,
    defaultSelected: [0],
    defaultFacets: { country: ['Chile'] },
  })
  await schemes(page, (scheme) => axe(page, scheme))
})

test('a click on a facet header opens a dialog named for the column, listing its values with their counts, and no facet menu is above the table', async ({
  page,
}) => {
  await mount(page, { columns: panelColumns })
  await expect(
    page
      .locator('.mc-data-table-toolbar')
      .getByRole('button')
      .filter({ hasText: /Country|Licence/ }),
  ).toHaveCount(0)
  await expect(columnButton(page, 'Country')).toHaveAttribute(
    'aria-haspopup',
    'dialog',
  )
  await columnButton(page, 'Country').click()
  await expect(panel(page, 'Country')).toBeVisible()
  const boxes = panel(page, 'Country').getByRole('checkbox')
  await expect(boxes).toHaveCount(5)
  for (const name of ['Chile', 'Ghana', 'Japan', 'Kenya', 'Perú'])
    await expect(value(page, name)).toHaveAccessibleDescription('6')
  await expect(headers(page)).toHaveText(['Name', 'Country', 'Year', 'Id'])
  expect(await calls(page)).toEqual([])
})

test('a facet value counts the rows that pass every other filter, so choosing Chile leaves Perú counted', async ({
  page,
}) => {
  await mount(page, { columns: panelColumns })
  await columnButton(page, 'Country').click()
  await value(page, 'Chile').click()
  await expect(value(page, 'Perú')).toHaveAccessibleDescription('6')
  await expect(value(page, 'Chile')).toHaveAccessibleDescription('6')
  await page.keyboard.press('Escape')
  await columnButton(page, 'Name').click()
  await panel(page, 'Name')
    .getByRole('searchbox', { name: 'Contains' })
    .fill('wave 1')
  await dismiss(page)
  await columnButton(page, 'Country').click()
  await expect(value(page, 'Chile')).toHaveAccessibleDescription('3')
  await expect(value(page, 'Perú')).toHaveAccessibleDescription('2')
  await dismiss(page)
  await filter(page).fill('chile')
  await columnButton(page, 'Country').click()
  await expect(value(page, 'Perú')).toHaveAccessibleDescription('0')
  await expect(value(page, 'Chile')).toHaveAccessibleDescription('3')
})

test('a text column opens a Contains searchbox that narrows ignoring case and accents, returns to the first page, and reports', async ({
  page,
}) => {
  await mount(page, { columns: panelColumns, defaultPage: 1 }, [
    'texts',
    'page',
  ])
  await expect(status(page)).toHaveText('Rows 11–20 of 30')
  await columnButton(page, 'Name').click()
  const contains = panel(page, 'Name').getByRole('searchbox', {
    name: 'Contains',
  })
  await contains.fill('WAVE 2')
  await expect(status(page)).toHaveText('Rows 1–10 of 11')
  await expect(columnButton(page, 'Name')).toHaveAccessibleName(
    'Name, filtered',
  )
  await expect(columnButton(page, 'Name')).toHaveAttribute('data-filtered', '')
  await expect(columnButton(page, 'Name')).toHaveText('Name, filtered')
  await contains.fill('')
  await expect(columnButton(page, 'Name')).toHaveAccessibleName('Name')
  await expect(columnButton(page, 'Name')).not.toHaveAttribute('data-filtered')
  expect(await calls(page)).toEqual([
    ['texts', { name: 'WAVE 2' }],
    ['page', 0],
    ['texts', {}],
  ])
})

test('a panel sorts from its Sort control, which sets aria-sort and reports; Clear filter is aria-disabled until the column filters', async ({
  page,
}) => {
  await mount(page, { columns: panelColumns }, ['facets'])
  // A click on a panelled header opens its panel; it does not sort.
  await columnButton(page, 'Country').click()
  await expect(header(page, 'Country')).toHaveAttribute('aria-sort', 'none')
  const dialog = panel(page, 'Country')
  await dialog.getByText('Descending').click()
  await expect(header(page, 'Country')).toHaveAttribute(
    'aria-sort',
    'descending',
  )
  await expect(shownRows(page).first()).toHaveText('Wave 2')
  await dialog.getByText('Ascending').click()
  await expect(header(page, 'Country')).toHaveAttribute(
    'aria-sort',
    'ascending',
  )
  await expect(shownRows(page).first()).toHaveText('Wave 1')
  const clear = dialog.getByRole('button', { name: 'Clear filter' })
  await expect(clear).toHaveAttribute('aria-disabled', 'true')
  await clear.click({ force: true })
  expect(await calls(page)).toEqual([
    ['sort', { column: 'country', direction: 'descending' }],
    ['sort', { column: 'country', direction: 'ascending' }],
  ])
  await value(page, 'Kenya').check()
  await expect(clear).not.toHaveAttribute('aria-disabled')
  await clear.click()
  await expect(value(page, 'Kenya')).not.toBeChecked()
  await expect(columnButton(page, 'Country')).toHaveAccessibleName('Country')
  expect((await calls(page)).slice(-2)).toEqual([
    ['facets', { country: ['Kenya'] }],
    ['facets', {}],
  ])
})

test('a filtered column says so by its mark and in words, and one that is sorted keeps its arrow', async ({
  page,
}) => {
  await mount(page, {
    columns: panelColumns,
    defaultSort: { column: 'country', direction: 'ascending' },
    defaultFacets: { country: ['Chile', 'Perú'] },
  })
  const button = columnButton(page, 'Country')
  await expect(button).toHaveAttribute('data-filtered', '')
  await expectSaidInWords(header(page, 'Country'), [
    'Country, filtered',
    'sorted ascending',
  ])
  await expect(button.locator('.mc-data-table-chosen')).toHaveText('2')
  await expect(button.locator('.mc-data-table-chosen')).toHaveAttribute(
    'aria-hidden',
    'true',
  )
  await expect(columnButton(page, 'Year')).toHaveCount(0)
  await expect(header(page, 'Year')).toHaveAttribute('aria-sort', 'none')
})

test('the keyboard reaches a panel: arrow up focuses the header button, Enter opens, Tab reaches a value, Space checks it, Escape closes with the button focused', async ({
  page,
}) => {
  await mount(page, { columns: panelColumns }, ['facets'])
  await clickCell(page.getByRole('gridcell', { name: 'Perú' }).first())
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  // React Aria hands a header's focus to its first focusable child.
  await expect(columnButton(page, 'Country')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel(page, 'Country')).toBeVisible()
  await tabTo(page, value(page, 'Chile'))
  await page.keyboard.press('Space')
  await expect(value(page, 'Chile')).toBeChecked()
  await page.keyboard.press('Escape')
  await expect(panel(page, 'Country')).toBeHidden()
  await nextFrame(page)
  await expect(columnButton(page, 'Country')).toBeFocused()
  await expect(columnButton(page, 'Country')).toHaveAccessibleName(
    'Country, filtered',
  )
  expect(await calls(page)).toEqual([['facets', { country: ['Chile'] }]])
})

test('in Contains, the first Escape empties the input and the second closes the panel', async ({
  page,
}) => {
  await mount(page, { columns: panelColumns })
  await columnButton(page, 'Name').click()
  const contains = panel(page, 'Name').getByRole('searchbox', {
    name: 'Contains',
  })
  await contains.fill('wave 2')
  await page.keyboard.press('Escape')
  await expect(contains).toHaveValue('')
  await expect(panel(page, 'Name')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel(page, 'Name')).toBeHidden()
  await nextFrame(page)
  await expect(columnButton(page, 'Name')).toBeFocused()
})

test('hiding a filtered column clears its filter; a filter given for a hidden column applies until Clear filters', async ({
  page,
}) => {
  await mount(page, { columns: panelColumns }, ['facets', 'texts'])
  await columnButton(page, 'Country').click()
  await value(page, 'Chile').click()
  await page.keyboard.press('Escape')
  await columnsTrigger(page).click()
  await item(page, 'Country').click()
  await page.keyboard.press('Escape')
  await expect(headers(page)).toHaveText(['Name', 'Year', 'Id'])
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
  expect((await calls(page)).at(-1)).toEqual(['facets', {}])
  await page.goto('/')
  await mount(page, {
    columns: panelColumns,
    defaultFacets: { licence: ['CC0'] },
  })
  await expect(status(page)).toHaveText('Rows 1–10 of 15')
  await filter(page).fill('zzz')
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
})

const reported = async (page: Page) =>
  (await calls(page)).filter((c) => c[0] !== 'columns')

test('hiding a filtered column returns to the first page and reports it after the cleared filter; hiding an unfiltered one keeps the page', async ({
  page,
}) => {
  const next = page.getByRole('button', { name: 'Next page' })
  await mount(page, { columns: panelColumns }, ['page', 'texts'])
  await columnButton(page, 'Name').click()
  await panel(page, 'Name')
    .getByRole('searchbox', { name: 'Contains' })
    .fill('Wave 1')
  await dismiss(page)
  await next.click()
  await expect(status(page)).toHaveText('Rows 11–11 of 11')
  await columnsTrigger(page).click()
  await item(page, 'Year').click()
  await page.keyboard.press('Escape')
  await expect(status(page)).toHaveText('Rows 11–11 of 11')
  await columnsTrigger(page).click()
  await item(page, 'Name').click()
  await page.keyboard.press('Escape')
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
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

test('a described header exposes its text as its button’s description, dotted, and opens it at the top of its panel', async ({
  page,
}) => {
  await mount(page, { columns: described }, ['facets'])
  const button = columnButton(page, 'Country')
  await expect(button).toHaveAttribute('data-described', '')
  await expect(button).toHaveAccessibleDescription(DESCRIPTION)
  await expectSaidInWords(button, DESCRIPTION)
  // The description is a hidden span in the scroll box, once; React Aria's Column
  // keeps its own description on the th and forwards no aria-describedby of ours.
  const [id, th] = await Promise.all([
    button.getAttribute('aria-describedby'),
    header(page, 'Country').getAttribute('aria-describedby'),
  ])
  expect(th ?? '').not.toContain(id)
  await expect(page.locator(`.mc-data-table-scroll > [id="${id}"]`)).toHaveText(
    DESCRIPTION,
  )
  await button.click()
  const dialog = panel(page, 'Country')
  await expect(dialog.locator('p').first()).toHaveText(DESCRIPTION)
  await dialog.getByText('Ascending').click()
  await expect(header(page, 'Country')).toHaveAttribute(
    'aria-sort',
    'ascending',
  )
  await value(page, 'Chile').check()
  await expect(status(page)).toHaveText('Rows 1–6 of 6')
  await page.keyboard.press('Escape')
  await expect(button).toHaveAccessibleDescription(DESCRIPTION)
  await columnsTrigger(page).click()
  await item(page, 'Country').click()
  await item(page, 'Country').click()
  await page.keyboard.press('Escape')
  await expect(columnButton(page, 'Country')).toHaveAccessibleDescription(
    DESCRIPTION,
  )
  expect((await calls(page)).map((c) => c[0])).toEqual([
    'sort',
    'facets',
    'columns',
    // Hiding the sorted, filtered column drops both.
    'sort',
    'facets',
    'columns',
  ])
})

test('a column with only a description gets a panel that holds it, and one with nothing keeps its click to sort', async ({
  page,
}) => {
  await mount(page, {
    columns: columns.map((c) =>
      c.key === 'year' ? { ...c, description: 'The year it ran.' } : c,
    ),
  })
  await expect(columnButton(page, 'Year')).toHaveAccessibleDescription(
    'The year it ran.',
  )
  await columnButton(page, 'Year').click()
  await expect(panel(page, 'Year')).toContainText('The year it ran.')
  await expect(panel(page, 'Year').getByRole('checkbox')).toHaveCount(0)
  await expect(panel(page, 'Year').getByRole('button')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await header(page, 'Name').click()
  await expect(header(page, 'Name')).toHaveAttribute('aria-sort', 'ascending')
})

test('before hydration the header buttons render with their filtered state, the text and axe pass', async ({
  page,
}) => {
  await unhydrated(page, {
    columns: described,
    defaultFacets: { country: ['Chile', 'Perú'] },
  })
  await expect(columnButton(page, 'Country')).toHaveAccessibleName(
    'Country, filtered',
  )
  await expect(columnButton(page, 'Country')).toHaveAccessibleDescription(
    DESCRIPTION,
  )
  await expect(shownRows(page)).toHaveCount(10)
  await expect(status(page)).toHaveText('Rows 1–10 of 12')
  await schemes(page, (scheme) => axe(page, scheme))
})

test('served, the header filters report and show the counts given, none otherwise', async ({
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
  await columnButton(page, 'Country').click()
  await expect(value(page, 'Chile')).toHaveAccessibleDescription('6')
  await expect(value(page, 'Perú')).toHaveAccessibleDescription('4')
  await expect(value(page, 'Kenya')).not.toHaveAccessibleDescription(/\d/)
  await value(page, 'Perú').check()
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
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
  await expect(status(page)).toHaveText('Rows 1–6 of 6')
  await columnButton(page, 'Country').click()
  await value(page, 'Chile').click()
  await expect(value(page, 'Kenya')).toHaveCount(0)
  expect(await calls(page)).toEqual([
    ['facets', { country: ['Chile', 'Kenya'] }],
  ])
  await value(page, 'Chile').click()
  expect((await calls(page)).at(-1)).toEqual(['facets', { country: ['Kenya'] }])
})

test('on a described column the keyboard reaches the header, Enter opens the description, Escape returns focus', async ({
  page,
}) => {
  await mount(page, { columns: described })
  await reach(page, 'Country')
  await page.keyboard.press('Enter')
  await expect(panel(page, 'Country').locator('p').first()).toHaveText(
    DESCRIPTION,
  )
  await page.keyboard.press('Escape')
  await expect(panel(page, 'Country')).toBeHidden()
  await nextFrame(page)
  await expect(columnButton(page, 'Country')).toBeFocused()
})

/** Arrows from a cell of Wave 2 to its toggle: left over the name and the checkbox. */
const toToggle = async (page: Page) => {
  await clickCell(page.getByRole('gridcell', { name: 'Perú' }).first())
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft')
}

const toggle = (page: Page, name: string) =>
  grid(page).getByRole('button', {
    name: `Show detail for ${name}`,
    exact: true,
  })

test('a row with detail expands and collapses from the keyboard, aria-expanded set, its band one cell across every column and no row of the pager', async ({
  page,
}) => {
  await mount(page, { selectable: true }, ['detail', 'selected', 'open'])
  await expect(toggle(page, 'Wave 1')).toHaveCount(0)
  const wave = toggle(page, 'Wave 2')
  await expect(wave).toHaveAttribute('aria-expanded', 'false')
  await expect(wave).not.toHaveAttribute('aria-controls')
  await toToggle(page)
  await expect(wave).toBeFocused()
  await page.evaluate(() => (window.calls.length = 0))
  await page.keyboard.press('Enter')
  await expect(wave).toHaveAttribute('aria-expanded', 'true')
  const band = grid(page).getByRole('gridcell', { name: 'Detail of Wave 2' })
  await expect(band).toBeVisible()
  await expect(
    band.locator(`[id="${(await wave.getAttribute('aria-controls'))!}"]`),
  ).toHaveText('Detail of Wave 2')
  expect(await band.getAttribute('colspan')).toBe('8')
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
  await page.keyboard.press('Space')
  await expect(wave).toHaveAttribute('aria-expanded', 'false')
  await expect(band).toHaveCount(0)
  await page.keyboard.press('Space')
  await expect(band).toBeVisible()
  expect(await calls(page)).toEqual([
    ['expanded', [1]],
    ['expanded', []],
    ['expanded', [1]],
  ])
})

test('toggling neither opens nor selects a row, a click toggles, and an open band is not selectable', async ({
  page,
}) => {
  await mount(page, { selectable: true }, ['detail', 'selected', 'open'])
  await toggle(page, 'Wave 2').click()
  await expect(toggle(page, 'Wave 2')).toHaveAttribute('aria-expanded', 'true')
  await grid(page).getByRole('gridcell', { name: 'Detail of Wave 2' }).click()
  await page.keyboard.press('Control+A')
  await page.keyboard.press('Meta+A')
  await expect(status(page)).toHaveText('Rows 1–10 of 30, 10 selected')
  expect(
    (await calls(page)).filter(([name]) => name === 'selected').at(-1),
  ).toEqual(['selected', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]])
  expect((await calls(page)).filter(([name]) => name === 'open')).toEqual([])
})

test('a per-row action neither opens nor selects its row, by click, Enter and Space', async ({
  page,
}) => {
  await mount(page, { selectable: true }, ['detail', 'selected', 'open'])
  const act = grid(page).getByRole('button', { name: 'Act Wave 3' })
  await act.click()
  await act.focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Space')
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
  expect(await calls(page)).toEqual([
    ['act', 2],
    ['act', 2],
    ['act', 2],
  ])
})

test('a checkbox in a cell neither opens nor selects its row, by its box and by its label', async ({
  page,
}) => {
  await mount(page, { selectable: true }, ['detail', 'selected', 'open'])
  const pick = grid(page).getByRole('checkbox', { name: 'Pick Wave 3' })
  await pick.check()
  await grid(page).getByText('Pick Wave 3').click()
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
  expect(await calls(page)).toEqual([
    ['pick', 2],
    ['pick', 2],
  ])
})

test('keyboard focus moves onto an open band and back, and Enter on it opens nothing', async ({
  page,
}) => {
  await mount(page, {}, ['detail', 'open'])
  await toggle(page, 'Wave 2').click()
  const band = grid(page).getByRole('gridcell', { name: 'Detail of Wave 2' })
  await page.keyboard.press('ArrowDown')
  await expect(band).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowUp')
  await expect(toggle(page, 'Wave 2')).toBeFocused()
  await expect(grid(page)).toHaveAccessibleDescription(
    /A row’s detail does not open\./,
  )
  expect((await calls(page)).filter(([name]) => name === 'open')).toEqual([])
})

for (const dir of ['ltr', 'rtl'] as const)
  test(`the toggle's chevron points ${dir === 'rtl' ? 'left' : 'right'} in ${dir}, and down when open`, async ({
    page,
  }) => {
    await page.evaluate((d) => (document.documentElement.dir = d), dir)
    await mount(page, {}, ['detail'])
    const icon = toggle(page, 'Wave 2').locator('.mc-icon')
    const mirrored = () => icon.evaluate((e) => getComputedStyle(e).scale)
    expect(await mirrored()).toBe(dir === 'rtl' ? '-1 1' : 'none')
    await toggle(page, 'Wave 2').click()
    await expect(icon).toHaveCSS('rotate', dir === 'rtl' ? '-90deg' : '90deg')
  })

test('a band key never equals a row key: rows keyed a and a·detail each resolve once, a band opens nothing, a row opens, and selecting reports the row key', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const calls: unknown[][] = (window.calls = [])
    void mount(
      h(ui.DataTable<{ id: string }>, {
        label: 'Surveys',
        rows: [{ id: 'a' }, { id: 'a\u00b7detail' }],
        columns: [{ key: 'id', header: 'Id' }],
        rowKey: (r) => r.id,
        selectable: true,
        defaultExpanded: ['a'],
        detail: (r) => h('p', null, `Detail of ${r.id}`),
        onOpen: (r) => calls.push(['open', r.id]),
        onSelectedChange: (k) => calls.push(['selected', k]),
      }),
    )
  })
  const keyed = (key: string) => grid(page).locator(`[data-key="${key}"]`)
  await expect(keyed('row\u00b7a')).toHaveCount(1)
  await expect(keyed('band\u00b7a')).toHaveCount(1)
  await expect(keyed('row\u00b7a\u00b7detail')).toHaveCount(1)
  await grid(page).getByRole('gridcell', { name: 'Detail of a' }).focus()
  await page.keyboard.press('Enter')
  expect(await calls(page)).toEqual([])
  await clickCell(grid(page).getByRole('rowheader', { name: 'a\u00b7detail' }))
  await page.keyboard.press('Space')
  expect(await calls(page)).toEqual([
    ['open', 'a\u00b7detail'],
    ['selected', ['a\u00b7detail']],
  ])
})

test('expanded is controlled when given', async ({ page }) => {
  await mount(page, { expanded: [1] }, ['detail'])
  await toggle(page, 'Wave 4').click()
  await expect(toggle(page, 'Wave 4')).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByText('Detail of Wave 2')).toBeVisible()
  await expect(page.getByText('Detail of Wave 4')).toHaveCount(0)
  expect(await calls(page)).toEqual([['expanded', [1, 3]]])
})

test('defaultExpanded opens rows at first', async ({ page }) => {
  await mount(page, { defaultExpanded: [3] }, ['detail'])
  await expect(page.getByText('Detail of Wave 4')).toBeVisible()
})

test('detailLabel names the toggle, and a table with detail renders its toggles before hydration', async ({
  page,
}) => {
  await unhydrated(page, {
    detail: (r: { id: number }) => (r.id % 2 ? 'More' : null),
    detailLabel: (r: { name: string }) => `More on ${r.name}`,
  })
  await expect(
    grid(page).getByRole('button', { name: 'More on Wave 2' }),
  ).toHaveAttribute('aria-expanded', 'false')
  await expect(grid(page).getByRole('button')).toHaveCount(5)
})

test('the toggle has the ring in light and dark', async ({ page }) => {
  await mount(page, { selectable: true }, ['detail'])
  await toggle(page, 'Wave 2').click()
  await schemes(page, async (scheme) => {
    await toToggle(page)
    await expect(toggle(page, 'Wave 2')).toBeFocused()
    expect(await ring(page), scheme).toEqual(['solid', '2px'])
  })
})

// A fresh page for each scheme: Firefox crashes on a click after axe.
for (const scheme of ['light', 'dark'] as const)
  test(`with a band open, axe passes in ${scheme}`, async ({ page }) => {
    await mount(page, { selectable: true }, ['detail'])
    await toggle(page, 'Wave 2').click()
    await schemes(page, async (s) => {
      if (s === scheme) await axe(page, s)
    })
  })

test('Tab is not held by a toggle or a cell Button: focus reaches the pager', async ({
  page,
  browserName,
}) => {
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  const out = async () => {
    // Some engines tab through every control in the grid first.
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press(tab)
      if (await page.evaluate(() => !document.activeElement!.closest('table')))
        return true
    }
    return false
  }
  await mount(page, { selectable: true }, ['detail'])
  await toToggle(page)
  await expect(toggle(page, 'Wave 2')).toBeFocused()
  expect(await out()).toBe(true)
  await grid(page).getByRole('button', { name: 'Act Wave 3' }).focus()
  expect(await out()).toBe(true)
})

test('a toggle clicked beside a selected row leaves the selection and reports the expansion; a click shows no ring', async ({
  page,
}) => {
  await mount(page, { selectable: true }, ['detail', 'selected', 'open'])
  await box(page, 'Wave 1').click()
  await page.evaluate(() => (window.calls.length = 0))
  await toggle(page, 'Wave 4').click()
  await expect(status(page)).toHaveText('Rows 1–10 of 30, 1 selected')
  expect(await calls(page)).toEqual([['expanded', [3]]])
  expect(await ring(page)).toEqual(['none', expect.any(String)])
})

const sites = (page: Page, wave = 'Wave 2') =>
  page.getByRole('grid', { name: `Sites of ${wave}` })

/** Where focus is: a nested grid's body row (-1 for its header) and column,
 *  or null outside it. */
const inInner = (page: Page, wave = 'Wave 2') =>
  page.evaluate((name) => {
    const el = document.activeElement
    const cell = el?.closest('td, th')
    const inner = el?.closest(`[aria-label="Sites of ${name}"]`)
    if (!inner || !cell) return null
    const tr = cell.closest('tr')!
    return {
      row: tr.closest('tbody')
        ? [...tr.parentElement!.children].indexOf(tr)
        : -1,
      col: [...tr.children].indexOf(cell),
    }
  }, wave)

const openNested = async (page: Page, waves = ['Wave 2']) => {
  await mount(page, {}, ['detail', 'nested'])
  for (const wave of waves) await toggle(page, wave).click()
  await expect(sites(page, waves[0])).toBeVisible()
}

/** Collapses a band without moving focus, as a controlled `expanded` would. */
const collapse = (page: Page, wave: string) =>
  toggle(page, wave).evaluate((el) => (el as HTMLElement).click())

test('a DataTable in a band keeps its own ArrowDown', async ({ page }) => {
  await openNested(page)
  await clickCell(sites(page).getByRole('rowheader', { name: 'Plot 1' }))
  expect(await inInner(page)).toEqual({ row: 0, col: 0 })
  await page.keyboard.press('ArrowDown')
  expect(await inInner(page)).toEqual({ row: 1, col: 0 })
})

test('a DataTable in a band keeps focus at its edges and moves between its cells', async ({
  page,
}) => {
  await openNested(page)
  await clickCell(sites(page).getByRole('rowheader', { name: 'Plot 3' }))
  for (const [key, at] of [
    ['ArrowDown', { row: 2, col: 0 }],
    ['PageDown', { row: 2, col: 0 }],
    ['End', { row: 2, col: 1 }],
  ] as const) {
    await page.keyboard.press(key)
    expect(await inInner(page), key).toEqual(at)
  }
  await clickCell(sites(page).getByRole('rowheader', { name: 'Plot 1' }))
  for (const [key, at] of [
    ['Home', { row: 0, col: 0 }],
    ['PageUp', { row: 0, col: 0 }],
    ['ArrowUp', { row: 0, col: 0 }],
    ['ArrowUp', { row: 0, col: 0 }],
  ] as const) {
    await page.keyboard.press(key)
    expect(await inInner(page), key).toEqual(at)
  }
  await clickCell(sites(page).getByRole('rowheader', { name: 'Plot 2' }))
  await page.keyboard.press('ArrowRight')
  expect(await inInner(page)).toEqual({ row: 1, col: 1 })
  await page.keyboard.press('ArrowLeft')
  expect(await inInner(page)).toEqual({ row: 1, col: 0 })
})

test('the outer table navigates again once focus leaves the nested one', async ({
  page,
}) => {
  await openNested(page)
  await clickCell(sites(page).getByRole('rowheader', { name: 'Plot 1' }))
  await clickCell(grid(page).getByRole('gridcell', { name: 'Chile' }).first())
  await page.keyboard.press('ArrowDown')
  await expect(
    grid(page).getByRole('gridcell', { name: 'Perú' }).first(),
  ).toBeFocused()
})

test('collapsing a band with focus inside it gives the outer table its keys back', async ({
  page,
}) => {
  await openNested(page)
  await clickCell(sites(page).getByRole('rowheader', { name: 'Plot 1' }))
  await collapse(page, 'Wave 2')
  await expect(sites(page)).toHaveCount(0)
  await clickCell(grid(page).getByRole('gridcell', { name: 'Chile' }).first())
  await page.keyboard.press('ArrowDown')
  await expect(
    grid(page).getByRole('gridcell', { name: 'Perú' }).first(),
  ).toBeFocused()
})

test('closing one band leaves the keys of the nested table focus is in', async ({
  page,
}) => {
  await openNested(page, ['Wave 2', 'Wave 4'])
  await clickCell(
    sites(page, 'Wave 4').getByRole('rowheader', { name: 'Plot 1' }),
  )
  await collapse(page, 'Wave 2')
  await expect(sites(page)).toHaveCount(0)
  await page.keyboard.press('ArrowDown')
  expect(await inInner(page, 'Wave 4')).toEqual({ row: 1, col: 0 })
})

test('with a nested DataTable open, axe passes in light and dark', async ({
  page,
}) => {
  await openNested(page)
  await schemes(page, (scheme) => axe(page, scheme))
})

const fitted = (page: Page, props: object = {}) =>
  mount(page, props, ['fitted'])

test('a column with hideBelow is not drawn while the table is under that width, and a live resize toggles it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await fitted(page)
  await expect(headers(page)).toHaveText(['Name', 'Year', 'Id'])
  await page.setViewportSize({ width: 1280, height: 812 })
  await expect(headers(page)).toHaveText(['Name', 'Country', 'Year', 'Id'])
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(headers(page)).toHaveText(['Name', 'Year', 'Id'])
})

test('ArrowRight across a narrow row never stops on a missing cell', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await fitted(page)
  await clickCell(page.getByRole('gridcell', { name: '2000' }).first())
  await page.keyboard.press('ArrowRight')
  await expect(page.locator(':focus')).toHaveText('without')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator(':focus')).toHaveText('Wave 1')
})

test('the column menu lists a width-hidden column unchecked and draws it when chosen, until the width changes the set', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await fitted(page)
  await columnsTrigger(page).click()
  await expect(item(page, 'Country')).toHaveAttribute('aria-checked', 'false')
  await item(page, 'Country').click()
  await page.keyboard.press('Escape')
  await expect(headers(page)).toHaveText(['Name', 'Country', 'Year', 'Id'])
  await page.setViewportSize({ width: 1280, height: 812 })
  await expect(headers(page)).toHaveText(['Name', 'Country', 'Year', 'Id'])
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(headers(page)).toHaveText(['Name', 'Year', 'Id'])
})

test('a width-hidden column keeps its facet, which the toolbar names and clears, and the row search still reads it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await fitted(page, { defaultFacets: { country: ['Chile'] } })
  await expect(status(page)).toHaveText('Rows 1–6 of 6')
  await expect(page.locator('.mc-data-table-toolbar')).toContainText(
    'Country: Chile',
  )
  await page.getByRole('button', { name: 'Clear Country filter' }).click()
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
  await expect(page.locator('.mc-data-table-held')).toHaveCount(0)
  await filter(page).fill('Perú')
  await expect(status(page)).toHaveText('Rows 1–6 of 6')
})

test('render and detail are told which columns are drawn', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await fitted(page)
  await expect(page.getByRole('rowheader').first()).toBeVisible()
  await expect(
    grid(page).locator('tbody tr').first().getByRole('gridcell').last(),
  ).toHaveText('without')
  await page.setViewportSize({ width: 1280, height: 812 })
  await expect(
    grid(page).locator('tbody tr').first().getByRole('gridcell').last(),
  ).toHaveText('with')
})

test('a table under 40rem tightens its cell and header padding', async ({
  page,
}) => {
  const padding = (selector: string) => () =>
    grid(page)
      .locator(selector)
      .first()
      .evaluate((el) => getComputedStyle(el).paddingInlineStart)
  await page.setViewportSize({ width: 375, height: 812 })
  await fitted(page)
  await expect.poll(padding('tbody td')).toBe('4px')
  await expect.poll(padding('.mc-data-table-head')).toBe('4px')
  await page.setViewportSize({ width: 1280, height: 812 })
  await expect.poll(padding('tbody td')).toBe('12px')
  await expect.poll(padding('.mc-data-table-head')).toBe('12px')
})

test('a sort on a width-hidden column survives a shrink and a widen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 812 })
  await fitted(page, {
    defaultSort: { column: 'country', direction: 'descending' },
  })
  await expect(shownRows(page).first()).toHaveText('Wave 2')
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(headers(page)).toHaveText(['Name', 'Year', 'Id'])
  await expect(shownRows(page).first()).toHaveText('Wave 2')
  await page.setViewportSize({ width: 1280, height: 812 })
  await expect(header(page, 'Country')).toHaveAttribute(
    'aria-sort',
    'descending',
  )
  await expect(shownRows(page).first()).toHaveText('Wave 2')
})

test('a filter given by prop on a hidden column shows in the toolbar, and its Clear restores the rows', async ({
  page,
}) => {
  await mount(page, { defaultFacets: { licence: ['CC0'] } }, ['fitted'])
  await expect(status(page)).toHaveText('Rows 1–10 of 15')
  await expect(page.locator('.mc-data-table-toolbar')).toContainText(
    'Licence: CC0',
  )
  await page.getByRole('button', { name: 'Clear Licence filter' }).click()
  await expect(status(page)).toHaveText('Rows 1–10 of 30')
})

test('detail is told which columns are drawn', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await mount(page, {}, ['fittedDetail'])
  await page.getByRole('button', { name: 'Show detail for Wave 2' }).click()
  await expect(grid(page)).toContainText('Detail without')
  await page.setViewportSize({ width: 1280, height: 812 })
  await expect(grid(page)).toContainText('Detail with')
  await expect(grid(page)).not.toContainText('Detail without')
})

test('at 320px a hideBelow column keeps the page from scrolling sideways and axe passes, and the server draws every column', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await fitted(page)
  await expect(headers(page)).toHaveText(['Name', 'Year', 'Id'])
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320)
  await schemes(page, (scheme) => axe(page, scheme))
  await page.goto('/')
  await unhydrated(page, {
    columns: columns.map((c) =>
      c.key === 'country' ? { ...c, hideBelow: 40 } : c,
    ),
  })
  await expect(headers(page)).toHaveText(['Name', 'Country', 'Year', 'Id'])
})

const actionsButton = (page: Page, text: string | RegExp) =>
  page.locator('.mc-data-table-toolbar').getByRole('button', { name: text })

test('actions gets every row the filter, a text filter, a facet, a sort and a page leave, in order', async ({
  page,
}) => {
  await mount(page, { columns: facetColumns }, ['actions'])
  await expect(actionsButton(page, 'Shown: 30, first Wave 1')).toBeVisible()
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(actionsButton(page, 'Shown: 30, first Wave 1')).toBeVisible()
  // Chile is every fifth row: 6 of 30.
  await filter(page).fill('wave 1')
  await expect(actionsButton(page, 'Shown: 11, first Wave 1')).toBeVisible()
  await filter(page).fill('')
  await columnButton(page, 'Country').click()
  await value(page, 'Chile').click()
  await page.keyboard.press('Escape')
  await expect(actionsButton(page, 'Shown: 6, first Wave 1')).toBeVisible()
  await header(page, 'Name').click()
  await header(page, 'Name').click()
  await expect(actionsButton(page, 'Shown: 6, first Wave 26')).toBeVisible()
})

test('actions sits after the filter and before the Columns trigger', async ({
  page,
}) => {
  await mount(page, {}, ['actions'])
  const lefts = await Promise.all(
    [filter(page), actionsButton(page, /^Shown/), columnsTrigger(page)].map(
      (l) => l.evaluate((el) => el.getBoundingClientRect().left),
    ),
  )
  expect(lefts[0]).toBeLessThan(lefts[1]!)
  expect(lefts[1]).toBeLessThan(lefts[2]!)
})

test('actions gets every row the text filter leaves', async ({ page }) => {
  await mount(page, { columns: panelColumns }, ['actions'])
  await columnButton(page, 'Name').click()
  await panel(page, 'Name')
    .getByRole('searchbox', { name: 'Contains' })
    .fill('Wave 2')
  await expect(actionsButton(page, 'Shown: 11, first Wave 2')).toBeVisible()
})

test('actions renders before hydration', async ({ page }) => {
  await page.evaluate(
    (html) => {
      document.getElementById('root')!.innerHTML = html
    },
    renderToString(
      createElement(DataTable<(typeof rows)[number]>, {
        ...surveys,
        rowKey: (r) => r.id,
        actions: (shown) => createElement('b', null, `Shown: ${shown.length}`),
      }),
    ),
  )
  await expect(page.getByText('Shown: 30')).toBeVisible()
})

test('given total, actions gets exactly rows', async ({ page }) => {
  await mount(page, { rows: rows.slice(0, 10), total: 30 }, ['actions'])
  await expect(actionsButton(page, 'Shown: 10, first Wave 1')).toBeVisible()
  await filter(page).fill('zzz')
  await expect(actionsButton(page, 'Shown: 10, first Wave 1')).toBeVisible()
})

test('a column with sortValue sorts by it in both directions while the filter reads value', async ({
  page,
}) => {
  await mount(page, { defaultPageSize: 50 }, ['ranked'])
  const first = () => shownRows(page).first()
  await header(page, 'Licence').click()
  await expect(header(page, 'Licence')).toHaveAttribute(
    'aria-sort',
    'ascending',
  )
  await expect(first()).toHaveText('Wave 2')
  await header(page, 'Licence').click()
  await expect(first()).toHaveText('Wave 1')
  await filter(page).fill('CC BY')
  await expect(status(page)).toHaveText('Rows 1–15 of 15')
})

const openCompact = async (page: Page, props: object = {}) => {
  await mount(page, props, ['detail', 'nested', 'compact'])
  await toggle(page, 'Wave 2').click()
  await expect(sites(page, 'Wave 2')).toBeVisible()
}

test('a compact table of three rows has no search, Columns or pager, and is one tab stop', async ({
  page,
  browserName,
}) => {
  await openCompact(page)
  const inner = sites(page, 'Wave 2')
  const band = page.locator('.mc-data-table[data-density="compact"]')
  await expect(page.locator('.mc-data-table')).toHaveCount(2)
  await expect(band).toHaveCount(1)
  await expect(band.getByRole('searchbox')).toHaveCount(0)
  await expect(band.getByRole('button', { name: 'Columns' })).toHaveCount(0)
  await expect(band.locator('.mc-pager')).toHaveCount(0)
  await expect(band.locator('.mc-data-table-toolbar')).toHaveCount(0)
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await clickCell(inner.getByRole('rowheader', { name: 'Plot 1' }))
  await expect(inner.locator(':focus')).toHaveCount(1)
  await page.keyboard.press(tab)
  await expect(inner.locator(':focus')).toHaveCount(0)
  // The next stop is the outer table's next row action.
  await expect(page.getByRole('button', { name: 'Act Wave 3' })).toBeFocused()
})

test('a compact table over a page shows its search and pager, and one with a hidden column its Columns menu', async ({
  page,
}) => {
  await mount(page, { density: 'compact', columns: facetColumns })
  await expect(page.locator('.mc-data-table')).toHaveCount(1)
  const root = page.locator('.mc-data-table[data-density="compact"]')
  await expect(root.getByRole('searchbox')).toBeVisible()
  await expect(root.getByRole('button', { name: 'Columns' })).toBeVisible()
  await expect(root.locator('.mc-pager')).toBeVisible()
  await mount(page, {
    density: 'compact',
    rows: rows.slice(0, 3),
    columns: columns.map((c) => ({ ...c, hidden: false })),
  })
  await expect(page.locator('.mc-data-table')).toHaveCount(1)
  await expect(root.getByRole('button', { name: 'Columns' })).toHaveCount(0)
  await expect(root.getByRole('searchbox')).toHaveCount(0)
  await expect(root.locator('.mc-pager')).toHaveCount(0)
})

test('a compact table keeps its toolbar for actions, and for a held filter chip', async ({
  page,
}) => {
  await mount(page, { density: 'compact', rows: rows.slice(0, 3) }, ['actions'])
  await expect(page.locator('.mc-data-table')).toHaveCount(1)
  await expect(actionsButton(page, 'Shown: 3, first Wave 1')).toBeVisible()
  await expect(page.getByRole('searchbox')).toHaveCount(0)
  await page.setViewportSize({ width: 375, height: 812 })
  await mount(
    page,
    {
      density: 'compact',
      rows: rows.slice(0, 3),
      facets: { country: ['Chile'] },
    },
    ['fitted'],
  )
  await expect(page.locator('.mc-data-table-toolbar')).toContainText(
    'Country: Chile',
  )
  await expect(page.getByRole('searchbox')).toHaveCount(0)
})

test('a compact table shows its pager while a row is selected', async ({
  page,
}) => {
  await mount(page, {
    density: 'compact',
    rows: rows.slice(0, 3),
    selectable: true,
    defaultSelected: [0],
  })
  await expect(page.locator('.mc-pager')).toBeVisible()
})

test('a compact cell has 4px of block padding', async ({ page }) => {
  await mount(page, { density: 'compact' })
  expect(
    await page
      .locator('.mc-table td')
      .first()
      .evaluate((el) => getComputedStyle(el).paddingBlockStart),
  ).toBe('4px')
})

test('axe passes in light and dark with a compact table in an open band', async ({
  page,
}) => {
  await openCompact(page)
  await schemes(page, (scheme) => axe(page, scheme))
})

const currentRows = (page: Page) =>
  grid(page).locator('tbody tr[aria-current="true"]')
const bar = (row: Locator) =>
  row.locator('> :first-child').evaluate((el) => {
    const s = getComputedStyle(el)
    return { width: s.borderInlineStartWidth, color: s.borderInlineStartColor }
  })

test('current marks exactly one row, announced and drawn with the accent bar', async ({
  page,
}) => {
  await mount(page, { current: 3 })
  await expect(currentRows(page)).toHaveCount(1)
  await expect(currentRows(page)).toContainText('Wave 4')
  const accent = await page.evaluate(() => {
    const el = document.createElement('i')
    el.style.color = 'var(--mc-line-accent)'
    document.body.append(el)
    const color = getComputedStyle(el).color
    el.remove()
    return color
  })
  expect((await bar(currentRows(page))).color).toBe(accent)
  await mount(page, { current: 5 })
  await expect(currentRows(page)).toHaveCount(1)
  await expect(currentRows(page)).toContainText('Wave 6')
})

test('current moves without a remount, by opening a row and by paging onto it', async ({
  page,
}) => {
  await mount(page, { current: 3 }, ['moving'])
  await expect(currentRows(page)).toContainText('Wave 4')
  await grid(page).getByRole('rowheader', { name: 'Wave 7' }).click()
  await expect(currentRows(page)).toHaveCount(1)
  await expect(currentRows(page)).toContainText('Wave 7')
  await mount(page, { current: 12 })
  await expect(currentRows(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(currentRows(page)).toHaveCount(1)
  await expect(currentRows(page)).toContainText('Wave 13')
})

test('given current off the page, no row is marked and every first cell reserves the bar', async ({
  page,
}) => {
  await mount(page, { current: 25 })
  await expect(currentRows(page)).toHaveCount(0)
  for (const row of await grid(page).locator('tbody tr').all())
    expect((await bar(row)).width).toBe('3px')
  await mount(page, { current: 3 })
  const lefts = await grid(page)
    .locator('tbody tr > :first-child')
    .evaluateAll((cells) => cells.map((c) => c.getBoundingClientRect().left))
  expect(new Set(lefts).size).toBe(1)
})

test('without current, no row reserves a bar', async ({ page }) => {
  await mount(page)
  expect((await bar(grid(page).locator('tbody tr').first())).width).toBe('0px')
})

test('a selected current row shows both marks, and axe passes in light and dark', async ({
  page,
}) => {
  await mount(page, { current: 3, selectable: true, defaultSelected: [3] })
  await expect(currentRows(page)).toHaveCount(1)
  await expect(currentRows(page)).toHaveAttribute('data-selected', 'true')
  await schemes(page, (scheme) => axe(page, scheme))
})

test('current is in the server HTML as data-current, and hydration adds aria-current', async ({
  page,
}) => {
  await unhydrated(page, { current: 3 })
  await expect(grid(page).locator('tbody tr[data-current]')).toHaveCount(1)
  await expect(currentRows(page)).toHaveCount(0)
  await mount(page, { current: 3 })
  await expect(currentRows(page)).toHaveCount(1)
})
