import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { Checkbox } from 'react-aria-components/Checkbox'
import {
  Cell,
  Column,
  Row,
  Table,
  TableBody,
  TableHeader,
} from 'react-aria-components/Table'
import { Button } from '../../input/Button.js'
import { cn } from '../../ground/cn.js'
import { Notice } from '../../status/Notice.js'
import { EmptyState, ErrorState, LoadingState } from '../../status/states.js'
import { Active } from './data-table/filters.js'
import { Pager } from './data-table/pager.js'
import { useTableState } from './data-table/state.js'
import { Bar } from './data-table/toolbar.js'

export type Value = string | number

export type DataTableColumn<R> = {
  key: string
  /** Its header, its item in the column menu, and its fieldset's legend in
   *  the Filters panel. */
  header: string
  /** What it sorts and filters by, and shows by default; `row[key]` unless set. */
  value?: (row: R) => Value
  /** What its cell shows, where that differs from `value`. */
  render?: (row: R) => ReactNode
  /** A press on its header sorts it. */
  sortable?: boolean
  /** Hidden until the column menu shows it. */
  hidden?: boolean
  /** What the column holds, shown in a tooltip on its header and read as its
   *  header's description. */
  description?: string
  /** Filters, in the Filters panel, by its values: `true` derives them from
   *  `rows`, an array gives them (in server mode, give them). */
  facet?: true | string[]
  /** Each facet value's row count, shown beside it. DataTable counts rows in
   *  memory; with `total`, give them, or none show. */
  facetCounts?: Record<string, number>
  /** Filters, in the Filters panel, by text its value contains, ignoring case
   *  and accents. A column with `facet` filters by its values instead. */
  textFilter?: boolean
  /** Holds numbers: its header and cells align to the end, in tabular
   *  numerals, so a place's digits line up down the column. A number with no
   *  `render` is formatted in the locale, with these options if given. */
  numeric?: boolean | Intl.NumberFormatOptions
}

/** Each faceted column's chosen values; a row passes when its value is one of
 *  them, for every column with a choice. */
export type DataTableFacets = Record<string, string[]>

/** Each text-filtered column's text; a row passes when its value contains it,
 *  for every column with text. */
export type DataTableTextFilters = Record<string, string>

export type DataTableSort = {
  column: string
  direction: 'ascending' | 'descending'
}

export type DataTableProps<R> = {
  /** The table's accessible name. */
  label: string
  rows: R[]
  columns: DataTableColumn<R>[]
  rowKey: (row: R) => string | number
  /** `undefined` keeps the rows' given order. */
  sort?: DataTableSort
  defaultSort?: DataTableSort
  onSortChange?: (sort: DataTableSort | undefined) => void
  filter?: string
  defaultFilter?: string
  onFilterChange?: (filter: string) => void
  /** The filter's label, shown above it, for what the rows are; `Filter rows` unless set or empty. */
  filterLabel?: string
  /** A filter on the common path, such as a stage, set in the toolbar after
   *  the search. */
  filters?: ReactNode
  /** The toolbar's count, given the rows that pass and every row:
   *  `128 rows`, or `42 of 128 rows` while narrowed. */
  countLabel?: (shown: number, total: number) => string
  pageSize?: number
  defaultPageSize?: number
  onPageSizeChange?: (size: number) => void
  pageSizes?: number[]
  visibleColumns?: string[]
  onVisibleColumnsChange?: (keys: string[]) => void
  facets?: DataTableFacets
  defaultFacets?: DataTableFacets
  onFacetsChange?: (facets: DataTableFacets) => void
  textFilters?: DataTableTextFilters
  defaultTextFilters?: DataTableTextFilters
  onTextFiltersChange?: (filters: DataTableTextFilters) => void
  /** Rows select, by a checkbox column. */
  selectable?: boolean
  selected?: Value[]
  defaultSelected?: Value[]
  onSelectedChange?: (keys: Value[]) => void
  /** What the selection bar offers for the selected rows: one primary
   *  Button, the bulk action most taken, and the rest secondary. */
  selectionActions?: (keys: Value[]) => ReactNode
  /** In server mode, selects every matching row, offered once the whole page
   *  is selected; in memory, DataTable selects them itself. */
  onSelectAll?: () => void
  /** A click on a row, or Enter, opens it. */
  onOpen?: (row: R) => void
  /** Zero-based. */
  page?: number
  defaultPage?: number
  onPageChange?: (page: number) => void
  /** Every row's count on the server; `rows` is then the current page, shown as given. */
  total?: number
  /** With no rows, placeholder rows; with rows, they stay, dimmed, under a
   *  running bar. */
  loading?: boolean
  /** Why the rows failed to load. With no rows it fills the body; with rows,
   *  a notice over them says they are as last loaded. */
  error?: ReactNode
  /** Loads again, from the error's Try again. */
  onRetry?: () => void
  /** What shows when `rows` is empty: an EmptyState with the `action` that
   *  adds the first row. */
  empty?: ReactNode
  /** `compact` rows are about 2rem tall, for a dense view; `comfortable`
   *  rows 44px. */
  density?: 'comfortable' | 'compact'
  className?: string
}

const SELECT = 'mc-select'
/** Placeholder rows on a first load, at most. */
const PLACEHOLDERS = 8
// `aria` validation: native mode sets an empty `title` on the input.
const selectBox = (
  <Checkbox
    slot="selection"
    validationBehavior="aria"
    className="mc-data-table-check"
  >
    <span className="mc-choice-input" aria-hidden />
  </Checkbox>
)

/** Rows held in memory, or paged from a server (`total`), under one toolbar:
 *  a search across the visible columns, a common-path filter, one Filters
 *  panel that narrows by each column's values or text, the count, and the
 *  column menu. A header press sorts. Rows select, with a selection bar in
 *  the toolbar's place, open, and page. Loading, refreshing, failing, empty
 *  and matching nothing each have a row of their own. Each state is
 *  controlled with its prop, else not. */
export function DataTable<R>(props: DataTableProps<R>) {
  const {
    label,
    rows,
    rowKey,
    loading,
    error,
    onRetry,
    empty,
    density = 'comfortable',
    className,
    selectable,
    onOpen,
  } = props
  const t = useTableState(props)
  // React Aria keeps a range's anchor on the Selection it reports; handing
  // back a plain Set would lose it, so the last one returns while it holds.
  const reported = useRef<Set<Value>>(undefined)
  const keys =
    reported.current &&
    reported.current.size === t.selected.length &&
    t.selected.every((k) => reported.current!.has(k))
      ? reported.current
      : new Set(t.selected)
  const root = useRef<HTMLDivElement>(null)
  const hintId = useId()
  const describedBy = (key: string) => `${hintId}-${key}`

  const first = Boolean(loading) && rows.length === 0
  const failed = error != null && !loading
  const held = rows.length > 0
  const shown = !first && !(failed && !held) && t.paged.length > 0

  // Rows that arrive after a loading or empty state stagger in, once; a table
  // rendered with rows starts settled, even with none matching its filter.
  const [arrival, setArrival] = useState<'waiting' | 'arriving' | 'settled'>(
    () => (held ? 'settled' : 'waiting'),
  )
  if (arrival === 'waiting' && shown) setArrival('arriving')
  useEffect(() => {
    if (arrival !== 'arriving') return
    let live = true
    // React Aria draws the rows a commit after the body: read their
    // animations a frame on.
    const frame = requestAnimationFrame(() => {
      const body = root.current?.querySelector('tbody')
      void Promise.allSettled(
        (body?.getAnimations({ subtree: true }) ?? []).map((a) => a.finished),
      ).then(() => live && setArrival('settled'))
    })
    return () => {
      live = false
      cancelAnimationFrame(frame)
    }
  }, [arrival])

  // Whether the table fits its box: then the page scrolls it, and its header
  // sticks to the viewport; else the box scrolls it both ways.
  const [fits, setFits] = useState(false)
  // Until measured, the box is uncapped, so the server's render holds.
  const [measured, setMeasured] = useState(false)
  const [head, setHead] = useState(0)
  useEffect(() => {
    const box = root.current?.querySelector<HTMLElement>(
      '.mc-data-table-scroll',
    )
    const table = box?.querySelector('table')
    if (!box || !table || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      // A box with no width, as in a closed details, scrolls until shown.
      setFits(box.clientWidth > 0 && table.scrollWidth <= box.clientWidth)
      setMeasured(true)
      setHead(table.tHead?.offsetHeight ?? 0)
    })
    observer.observe(box)
    observer.observe(table)
    return () => observer.disconnect()
  }, [])

  const focusSearch = () =>
    requestAnimationFrame(() =>
      root.current
        ?.querySelector<HTMLInputElement>(
          '.mc-data-table-bar > :not(.mc-swap-out) input[type="search"]',
        )
        ?.focus(),
    )
  const open = (key: Value) => {
    const row = rows.find((r) => rowKey(r) === key)
    if (row) onOpen?.(row)
  }
  type Col = (typeof t.shown)[number]
  const cell = (c: Col, row: R) => {
    if (c.render) return c.render(row)
    const v = t.value(c, row)
    return c.numeric && typeof v === 'number'
      ? new Intl.NumberFormat(
          t.locale,
          typeof c.numeric === 'object' ? c.numeric : undefined,
        ).format(v)
      : v
  }
  const numeric = (c: Col) =>
    c.numeric ? 'mc-data-table-numeric mc-numeric' : undefined

  const state = () => {
    if (failed && !held)
      return <ErrorState onRetry={onRetry}>{error}</ErrorState>
    if (first)
      return (
        <LoadingState shape="rows" count={Math.min(t.pageSize, PLACEHOLDERS)} />
      )
    if (t.served ? !t.narrowing.length : !held)
      return empty ?? <EmptyState title="No rows" />
    return (
      <EmptyState
        title="No matching rows"
        action={
          <Button
            variant="secondary"
            onClick={() => {
              t.clearAll(true)
              focusSearch()
            }}
          >
            Clear filters
          </Button>
        }
      >
        No rows match {t.narrowing.map((n) => n.said).join(' and ')}.
      </EmptyState>
    )
  }

  return (
    <div
      ref={root}
      className={cn(
        'mc-data-table',
        density === 'compact' && 'mc-data-table-compact',
        className,
      )}
      aria-busy={loading || undefined}
      data-openable={onOpen ? '' : undefined}
    >
      <Bar t={t} props={props} ready={!first} onUnpicked={focusSearch} />
      <Active t={t} onCleared={focusSearch} />
      {failed && held && (
        <Notice
          tone="caution"
          role="alert"
          action={
            onRetry && (
              <Button variant="secondary" size="compact" onClick={onRetry}>
                Try again
              </Button>
            )
          }
        >
          These rows are as they last loaded. {error}
        </Notice>
      )}
      <div
        className="mc-data-table-scroll"
        data-fits={fits ? '' : undefined}
        data-measured={measured ? '' : undefined}
        style={{ '--mc-data-table-head': `${head}px` } as CSSProperties}
      >
        {onOpen && (
          <span id={hintId} hidden>
            {selectable
              ? 'Enter opens a row while none is selected.'
              : 'Enter opens a row.'}
          </span>
        )}
        {t.shown.map(
          (c) =>
            c.description && (
              <span key={c.key} id={describedBy(c.key)} hidden>
                {c.description}
              </span>
            ),
        )}
        {loading && held && <div className="mc-data-table-busy" aria-hidden />}
        <Table
          aria-label={label}
          aria-describedby={onOpen ? hintId : undefined}
          className="mc-table"
          selectionMode={selectable ? 'multiple' : 'none'}
          selectedKeys={keys}
          onSelectionChange={(next) => {
            reported.current = next === 'all' ? undefined : (next as Set<Value>)
            t.setSelected(
              next === 'all'
                ? [...new Set([...t.selected, ...t.paged.map(rowKey)])]
                : [...next],
            )
          }}
          onRowAction={onOpen && open}
          sortDescriptor={t.sort}
          onSortChange={(d) =>
            t.sortTo({ column: String(d.column), direction: d.direction })
          }
        >
          <TableHeader>
            {selectable && (
              <Column id={SELECT} className="mc-data-table-select">
                {selectBox}
              </Column>
            )}
            {t.shown.map((c, i) => (
              <Column
                key={c.key}
                id={c.key}
                isRowHeader={i === 0}
                allowsSorting={c.sortable}
                textValue={c.header}
                className={cn(
                  numeric(c),
                  i === 0 && 'mc-data-table-lead',
                  c.description && 'mc-data-table-described',
                )}
                // React Aria's column takes no description of its own; the
                // header keeps its sort description beside this one.
                ref={(th) => {
                  const id = c.description && describedBy(c.key)
                  const now = th?.getAttribute('aria-describedby') ?? ''
                  if (th && id && !now.split(' ').includes(id))
                    th.setAttribute('aria-describedby', `${now} ${id}`.trim())
                }}
              >
                {c.header}
                {c.description && (
                  <span className="mc-data-table-tip mc-tooltip" aria-hidden>
                    {c.description}
                  </span>
                )}
              </Column>
            ))}
          </TableHeader>
          <TableBody
            className={cn(
              loading && held && 'mc-data-table-refreshing',
              arrival === 'arriving' && 'mc-data-table-arriving',
            )}
            renderEmptyState={state}
          >
            {(shown ? t.paged : []).map((row) => (
              <Row key={rowKey(row)} id={rowKey(row)}>
                {selectable && (
                  <Cell className="mc-data-table-select">{selectBox}</Cell>
                )}
                {t.shown.map((c, i) => (
                  <Cell
                    key={c.key}
                    className={cn(numeric(c), i === 0 && 'mc-data-table-lead')}
                  >
                    {cell(c, row)}
                  </Cell>
                ))}
              </Row>
            ))}
          </TableBody>
        </Table>
      </div>
      <Pager t={t} loading={first} />
    </div>
  )
}
