import { useEffect, useState } from 'react'
import {
  Button,
  DataTable,
  EmptyState,
  Choice,
  type DataTableColumn,
  type DataTableFacets,
  type DataTableSort,
  type DataTableTextFilters,
  type DataTableView,
} from '@metacensus/library-ui'

type Survey = {
  id: number
  name: string
  country: string
  year: number
  responses: number
  licence: string
}

// Generated from a seeded word list: no real records.
const TOPICS = ['Housing', 'Health', 'Transit', 'Water', 'Schools', 'Work']
const COUNTRIES = ['Chile', 'Perú', 'Kenya', 'Japan', 'Ghana', 'Norway']
const LICENCES = ['CC BY 4.0', 'CC0 1.0', 'ODbL 1.0']
let seed = 7
const next = (n: number) => {
  seed = (seed * 16807) % 2147483647
  return seed % n
}
const SURVEYS: Survey[] = Array.from({ length: 60 }, (_, i) => ({
  id: i,
  name: `${TOPICS[next(TOPICS.length)]} wave ${i + 1}`,
  country: COUNTRIES[next(COUNTRIES.length)]!,
  year: 2010 + next(15),
  responses: 200 + next(20000),
  licence: LICENCES[next(LICENCES.length)]!,
}))

const COLUMNS: DataTableColumn<Survey>[] = [
  { key: 'name', header: 'Name', sortable: true, textFilter: true },
  { key: 'country', header: 'Country', sortable: true, facet: true },
  {
    key: 'year',
    header: 'Year',
    sortable: true,
    numeric: { useGrouping: false },
  },
  {
    key: 'responses',
    header: 'Responses',
    numeric: true,
    description: 'Completed questionnaires the survey received.',
    sortable: true,
  },
  { key: 'licence', header: 'Licence', hidden: true, facet: LICENCES },
]

const table = {
  rows: SURVEYS,
  columns: COLUMNS,
  rowKey: (s: Survey) => s.id,
}

const COUNTS = (rows: Survey[], key: 'country' | 'licence', values: string[]) =>
  rows.reduce<Record<string, number>>(
    (counts, s) => ({ ...counts, [s[key]]: counts[s[key]]! + 1 }),
    Object.fromEntries(values.map((v) => [v, 0])),
  )

export function Static() {
  return (
    <DataTable label="Surveys, as served" {...table} defaultPageSize={10} />
  )
}

const NEWEST: DataTableSort = { column: 'year', direction: 'descending' }

export function Tracked() {
  const [sort, setSort] = useState<DataTableSort | undefined>(NEWEST)
  const [filter, setFilter] = useState('')
  const [size, setSize] = useState(25)
  const [shown, setShown] = useState(() =>
    COLUMNS.filter((c) => !c.hidden).map((c) => c.key),
  )
  return (
    <div>
      <DataTable
        label="Surveys"
        filterLabel="Filter surveys"
        {...table}
        defaultSort={NEWEST}
        onSortChange={setSort}
        defaultPageSize={size}
        onFilterChange={setFilter}
        onPageSizeChange={setSize}
        onVisibleColumnsChange={setShown}
      />
      <p className="note">
        sort: {sort ? `${sort.column} ${sort.direction}` : 'none'}; filter: “
        {filter}”; page size: {size}; columns: {shown.join(', ')}
      </p>
    </div>
  )
}

export function Faceted() {
  const [facets, setFacets] = useState<DataTableFacets>({})
  const [texts, setTexts] = useState<DataTableTextFilters>({})
  const [picked, setPicked] = useState<(string | number)[]>([])
  const [opened, setOpened] = useState<Survey>()
  return (
    <div>
      <DataTable
        label="Surveys, faceted"
        {...table}
        defaultPageSize={10}
        onFacetsChange={setFacets}
        onTextFiltersChange={setTexts}
        selectable
        onSelectedChange={setPicked}
        onOpen={setOpened}
        actions={(shown) => (
          <span className="note">
            Shown: {shown.length}
            {shown[0] ? `, first ${shown[0].name}` : ''}
          </span>
        )}
      />
      <p className="note">
        facets:{' '}
        {Object.entries(facets)
          .map(([key, values]) => `${key} ${values.join(' or ')}`)
          .join('; ') || 'none'}
        ; text filters:{' '}
        {Object.entries(texts)
          .map(([key, text]) => `${key} “${text}”`)
          .join('; ') || 'none'}
        ; selected: {picked.length}; opened: {opened ? opened.name : 'none'}
      </p>
    </div>
  )
}

export function Expanding() {
  const [flagged, setFlagged] = useState<string>()
  const [opened, setOpened] = useState<Survey>()
  return (
    <div>
      <DataTable
        label="Surveys, with detail"
        current={opened?.id}
        {...table}
        columns={[
          ...COLUMNS,
          {
            key: 'flag',
            header: 'Flag',
            render: (s) => (
              <Button
                variant="secondary"
                size="compact"
                onClick={() => setFlagged(s.name)}
              >
                Flag
                <span className="note"> {s.name}</span>
              </Button>
            ),
          },
        ]}
        defaultPageSize={5}
        selectable
        onOpen={setOpened}
        detail={(s) =>
          s.year % 2 ? (
            <div>
              <p>
                {s.name}: {s.responses.toLocaleString('en')} responses in{' '}
                {s.country}, {s.year}, licensed {s.licence}.
              </p>
              <DataTable
                label={`Sites of ${s.name}`}
                nested
                rowKey={(site) => site.place}
                rows={['Dune', 'Fen', 'Ridge'].map((place, i) => ({
                  place,
                  plots: i + 2,
                }))}
                columns={[
                  { key: 'place', header: 'Place' },
                  { key: 'plots', header: 'Plots' },
                ]}
              />
            </div>
          ) : null
        }
      />
      <p className="note">
        flagged: {flagged ?? 'none'}; opened: {opened ? opened.name : 'none'}
      </p>
    </div>
  )
}

/** Country and Responses leave a narrow table; the name says the country then. */
export function Fitting() {
  return (
    <DataTable
      label="Surveys, by width"
      {...table}
      columns={COLUMNS.map((c) =>
        c.key === 'country' || c.key === 'responses'
          ? { ...c, hideBelow: 40 }
          : c.key === 'name'
            ? {
                ...c,
                render: (s: Survey, { shown }: DataTableView) =>
                  shown.has('country') ? s.name : `${s.name}, ${s.country}`,
              }
            : c,
      )}
      defaultPageSize={10}
    />
  )
}

export function SortedAndFiltered() {
  return (
    <DataTable
      label="Surveys, sorted and filtered"
      {...table}
      defaultPageSize={10}
      defaultSort={{ column: 'country', direction: 'ascending' }}
      defaultFacets={{ country: ['Chile', 'Perú'] }}
    />
  )
}

/** Answers from SURVEYS after a short delay, as a server would. */
export function Served() {
  const [filter, setFilter] = useState('')
  const [facets, setFacets] = useState<DataTableFacets>({})
  const [texts, setTexts] = useState<DataTableTextFilters>({})
  const [sort, setSort] = useState<DataTableSort | undefined>()
  const [at, setAt] = useState(0)
  const [size, setSize] = useState(10)
  const [answer, setAnswer] = useState<{
    rows: Survey[]
    total: number
    counts: Record<'country' | 'licence', Record<string, number>>
  }>()
  useEffect(() => {
    const wait = setTimeout(() => {
      const text = filter.toLowerCase()
      const passing = (except?: string) =>
        SURVEYS.filter(
          (s) =>
            s.name.toLowerCase().includes(text) &&
            (!texts.name ||
              s.name.toLowerCase().includes(texts.name.toLowerCase())) &&
            (['country', 'licence'] as const).every(
              (key) =>
                key === except ||
                !facets[key]?.length ||
                facets[key].includes(s[key]),
            ),
        )
      const matched = passing()
      const key = sort?.column as keyof Survey | undefined
      if (key)
        matched.sort(
          (a, b) =>
            (a[key] > b[key] ? 1 : a[key] < b[key] ? -1 : 0) *
            (sort!.direction === 'descending' ? -1 : 1),
        )
      setAnswer({
        rows: matched.slice(at * size, (at + 1) * size),
        total: matched.length,
        counts: {
          country: COUNTS(passing('country'), 'country', COUNTRIES),
          licence: COUNTS(passing('licence'), 'licence', LICENCES),
        },
      })
    }, 400)
    return () => clearTimeout(wait)
  }, [filter, facets, texts, sort, at, size])
  return (
    <DataTable
      label="Surveys, from a server"
      {...table}
      columns={COLUMNS.map((c) =>
        answer && (c.key === 'country' || c.key === 'licence')
          ? { ...c, facetCounts: answer.counts[c.key] }
          : c,
      )}
      rows={answer?.rows ?? []}
      total={answer?.total ?? 0}
      loading={!answer}
      filter={filter}
      onFilterChange={setFilter}
      facets={facets}
      onFacetsChange={setFacets}
      textFilters={texts}
      onTextFiltersChange={setTexts}
      sort={sort}
      onSortChange={setSort}
      page={at}
      onPageChange={setAt}
      pageSize={size}
      onPageSizeChange={setSize}
    />
  )
}

type State =
  'loading' | 'refreshing' | 'error' | 'error-rows' | 'empty' | 'no-match'

const STATES: { value: State; label: string }[] = [
  { value: 'loading', label: 'Loading' },
  { value: 'refreshing', label: 'Refreshing' },
  { value: 'error', label: 'Error' },
  { value: 'error-rows', label: 'Error, rows held' },
  { value: 'empty', label: 'Empty' },
  { value: 'no-match', label: 'No match' },
]

/** One table in each state, chosen, and a state given as `state`. */
export function States({ state: given }: { state?: State }) {
  const [state, setState] = useState<State>(given ?? 'loading')
  const rows =
    state === 'loading' || state === 'error' || state === 'empty'
      ? []
      : SURVEYS.slice(0, 12)
  return (
    <div>
      {!given && (
        <Choice
          label="State"
          options={STATES}
          value={state}
          onChange={setState}
        />
      )}
      <DataTable
        key={state}
        label={`Surveys, ${STATES.find((s) => s.value === state)!.label.toLowerCase()}`}
        {...table}
        rows={rows}
        loading={state === 'loading' || state === 'refreshing'}
        error={
          state === 'error' || state === 'error-rows'
            ? 'The survey index did not answer.'
            : undefined
        }
        onRetry={() => setState('refreshing')}
        defaultFacets={
          state === 'no-match' ? { country: ['Japan'] } : undefined
        }
        defaultFilter={state === 'no-match' ? 'Water' : undefined}
        empty={
          <EmptyState
            title="No surveys yet"
            action={<Button variant="secondary">Add a survey</Button>}
          >
            A survey shows here once its first wave is in.
          </EmptyState>
        }
        defaultPageSize={10}
      />
    </div>
  )
}

/** Rows selected, with one primary bulk action and a secondary one. */
export function Selected() {
  const [done, setDone] = useState('')
  return (
    <div>
      <DataTable
        label="Surveys, selected"
        {...table}
        defaultPageSize={10}
        selectable
        defaultSelected={SURVEYS.slice(0, 10).map((s) => s.id)}
        selectionActions={(keys) => (
          <>
            <Button onClick={() => setDone(`Exported ${keys.length}`)}>
              Export
            </Button>
            <Button
              variant="secondary"
              onClick={() => setDone(`Archived ${keys.length}`)}
            >
              Archive
            </Button>
          </>
        )}
      />
      <p className="note">last action: {done || 'none'}</p>
    </div>
  )
}

/** Compact rows, for a dense view. */
export function Compact() {
  return (
    <DataTable
      label="Surveys, compact"
      {...table}
      defaultPageSize={10}
      density="compact"
      selectable
    />
  )
}

const WIDE: DataTableColumn<Survey>[] = [
  ...COLUMNS.map((c) => ({ ...c, hidden: false })),
  ...['Lead', 'Method', 'Sample', 'Weighting', 'Mode', 'Funder'].map(
    (header, i) => ({
      key: `extra-${i}`,
      header,
      value: (s: Survey) => `${header} ${(s.id % 4) + 1}`,
    }),
  ),
]

/** More columns than the box holds: it scrolls both ways, its header and
 *  first column held. */
export function Overflowing() {
  return (
    <DataTable
      label="Surveys, every field"
      {...table}
      columns={WIDE}
      defaultPageSize={25}
      selectable
      onOpen={() => {}}
    />
  )
}
