import { useEffect, useState } from 'react'
import {
  DataTable,
  SegmentedControl,
  type DataTableColumn,
  type DataTableFacets,
  type DataTableSort,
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
  { key: 'name', header: 'Name', sortable: true },
  { key: 'country', header: 'Country', sortable: true, facet: true },
  { key: 'year', header: 'Year', sortable: true },
  {
    key: 'responses',
    header: 'Responses',
    sortable: true,
    render: (s) => s.responses.toLocaleString('en'),
  },
  { key: 'licence', header: 'Licence', hidden: true, facet: LICENCES },
]

const table = {
  rows: SURVEYS,
  columns: COLUMNS,
  rowKey: (s: Survey) => s.id,
}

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
  const [picked, setPicked] = useState<(string | number)[]>([])
  const [opened, setOpened] = useState<Survey>()
  return (
    <div>
      <DataTable
        label="Surveys, faceted"
        {...table}
        defaultPageSize={10}
        onFacetsChange={setFacets}
        selectable
        onSelectedChange={setPicked}
        onOpen={setOpened}
      />
      <p className="note">
        facets:{' '}
        {Object.entries(facets)
          .map(([key, values]) => `${key} ${values.join(' or ')}`)
          .join('; ') || 'none'}
        ; selected: {picked.length}; opened: {opened ? opened.name : 'none'}
      </p>
    </div>
  )
}

/** Answers from SURVEYS after a short delay, as a server would. */
export function Served() {
  const [filter, setFilter] = useState('')
  const [facets, setFacets] = useState<DataTableFacets>({})
  const [sort, setSort] = useState<DataTableSort | undefined>()
  const [at, setAt] = useState(0)
  const [size, setSize] = useState(10)
  const [answer, setAnswer] = useState<{ rows: Survey[]; total: number }>()
  useEffect(() => {
    const wait = setTimeout(() => {
      const text = filter.toLowerCase()
      const matched = SURVEYS.filter(
        (s) =>
          s.name.toLowerCase().includes(text) &&
          (['country', 'licence'] as const).every(
            (key) => !facets[key]?.length || facets[key].includes(s[key]),
          ),
      )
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
      })
    }, 400)
    return () => clearTimeout(wait)
  }, [filter, facets, sort, at, size])
  return (
    <DataTable
      label="Surveys, from a server"
      {...table}
      rows={answer?.rows ?? []}
      total={answer?.total ?? 0}
      loading={!answer}
      filter={filter}
      onFilterChange={setFilter}
      facets={facets}
      onFacetsChange={setFacets}
      sort={sort}
      onSortChange={setSort}
      page={at}
      onPageChange={setAt}
      pageSize={size}
      onPageSizeChange={setSize}
    />
  )
}

export function States() {
  const [state, setState] = useState<'rows' | 'empty' | 'loading'>('empty')
  return (
    <div>
      <SegmentedControl
        label="State"
        options={[
          { value: 'rows', label: 'Rows' },
          { value: 'empty', label: 'Empty' },
          { value: 'loading', label: 'Loading' },
        ]}
        value={state}
        onChange={setState}
      />
      <DataTable
        label="Surveys, by state"
        {...table}
        rows={state === 'empty' ? [] : SURVEYS.slice(0, 5)}
        loading={state === 'loading'}
        empty="No surveys yet."
        defaultPageSize={10}
      />
    </div>
  )
}
