import {
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from 'react'
import { Button as AriaButton } from 'react-aria-components/Button'
import { Checkbox } from 'react-aria-components/Checkbox'
import {
  Cell,
  Column,
  Row,
  Table,
  TableBody,
  TableHeader,
  TableStateContext,
} from 'react-aria-components/Table'
import { Button } from '../../input/Button.js'
import { ChevronRightIcon } from '../../glyphs/icons/ChevronRightIcon.js'
import { cn } from '../../ground/cn.js'
import { Notice } from '../../status/Notice.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  RefreshBar,
} from '../../status/states.js'
import { useShownBusy } from '../../ground/busy.js'
import { Active } from './data-table/filters.js'
import { Pager } from './data-table/pager.js'
import { useTableState } from './data-table/state.js'
import { Bar } from './data-table/toolbar.js'

export type Value = string | number

/** A band's content. While focus is in a grid inside it, that grid owns its
 *  keys: the table it sits in stops navigating. */
function Band({ id, children }: { id: string; children: ReactNode }) {
  const setHeld = useContext(TableStateContext)?.setKeyboardNavigationDisabled
  const ref = useRef<HTMLDivElement>(null)
  const held = useRef(false)
  const hold = (on: boolean) => {
    held.current = on
    setHeld?.(on)
  }
  useEffect(
    () => () => {
      if (held.current) setHeld?.(false)
    },
    [setHeld],
  )
  return (
    <div
      id={id}
      ref={ref}
      onFocus={(e) => {
        const grid = (e.target as Element).closest('[role=grid]')
        hold(grid !== null && ref.current!.contains(grid))
      }}
      onBlur={(e) => {
        if (!ref.current!.contains(e.relatedTarget as Node | null)) hold(false)
      }}
    >
      {children}
    </div>
  )
}

/** What a table says about itself to `render` and `detail`: the keys of the
 *  columns it draws now, which a page reads to show inline what a column
 *  left out holds. */
export type DataTableView = { shown: ReadonlySet<string> }

/** The table's own width, in rem, under which it is narrow. */
const NARROW = 40

export type DataTableColumn<R> = {
  key: string
  /** Its header, its item in the column menu, and its fieldset's legend in
   *  the Filters panel. */
  header: string
  /** What it filters and shows by default, and sorts by unless `sortValue` is
   *  set; `row[key]` unless set. */
  value?: (row: R) => Value
  /** What it sorts by, where that differs from `value`; `value` still filters and shows. */
  sortValue?: (row: R) => Value
  /** What its cell shows, where that differs from `value`. */
  render?: (row: R, table: DataTableView) => ReactNode
  /** A press on its header sorts it. */
  sortable?: boolean
  /** Hidden until the column menu shows it. */
  hidden?: boolean
  /** Not drawn while the table is narrower than this many rem; the column
   *  menu still lists it, and its sort and filters still apply. */
  hideBelow?: number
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
  /** What a row's band shows beneath it when expanded; a row it returns
   *  `null` for has no toggle. A `DataTable` in the band keeps its own keys. */
  detail?: (row: R, table: DataTableView) => ReactNode | null
  /** The keys of the rows whose band is open. */
  expanded?: Value[]
  defaultExpanded?: Value[]
  onExpandedChange?: (keys: Value[]) => void
  /** The toggle's name; `Show detail for <first column's value>` unless set. */
  detailLabel?: (row: R) => string
  /** Zero-based. */
  page?: number
  defaultPage?: number
  onPageChange?: (page: number) => void
  /** Every row's count on the server; `rows` is then the current page, shown as given. */
  total?: number
  /** Drawn at the toolbar's end, before Columns, given the rows the search,
   *  text filters and facets pass, in their sorted order across every page;
   *  with `total`, `rows` as given. Not drawn while rows are selected, when
   *  the selection bar replaces the toolbar. */
  actions?: (shown: readonly R[]) => ReactNode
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
  /** For a table in another's detail: compact rows, a tighter gap, and chrome
   *  only where it has work to do. The search shows above one page of rows or
   *  while held, and Columns where a column is `hidden`; the toolbar goes
   *  when it holds neither, nor `actions`, `filters` or a filtering column. */
  nested?: boolean
  /** The key of the row a reader is returning to, drawn and announced as
   *  current; given at all, every row reserves its bar, so none shifts. */
  current?: Value
  className?: string
}

const SELECT = 'mc-select'
const EXPAND = 'mc-expand'
/** A row's collection key and a band's, each with a prefix of its own, so no
 *  row key equals a band key whatever `rowKey` returns. Neither holds a
 *  character `CSS.escape` rewrites, so React Aria finds them by `data-key`. */
const rowId = (key: Value) => `row\u00b7${key}`
const bandKey = (key: Value) => `band\u00b7${key}`
/** What a press or key in a cell leaves to its own control. */
const CONTROL =
  'button, a[href], input, select, textarea, label, summary, [role=button], [role=link], [role=checkbox], [role=switch], [contenteditable]:not([contenteditable=false])'
const own = (e: SyntheticEvent) => {
  if ('key' in e && e.key !== 'Enter' && e.key !== ' ') return
  if ((e.target as Element).closest(CONTROL)) e.stopPropagation()
}

/** A press or key on a control inside a cell is the control's: it does not
 *  open or select the row. */
function Own({ children }: { children: ReactNode }) {
  return (
    <span
      className="mc-data-table-cell"
      onPointerDown={own}
      onClick={own}
      onKeyDown={own}
      onKeyUp={own}
    >
      {children}
    </span>
  )
}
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
  usePressableStyle()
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
    detail,
    detailLabel,
    columns,
  } = props
  const root = useRef<HTMLDivElement>(null)
  const thresholds = [
    ...new Set([NARROW, ...columns.flatMap((c) => c.hideBelow ?? [])]),
  ]
  const thresholdKey = thresholds.join(',')
  // The server and the first render draw every column; the measure below
  // lands before the first paint.
  const [width, setWidth] = useState<number>()
  useLayoutEffect(() => {
    const box = root.current!
    const steps = thresholdKey.split(',').map(Number)
    const stage = (w: number) => steps.filter((s) => w < s).length
    const measure = () => {
      const rem = parseFloat(
        getComputedStyle(document.documentElement).fontSize,
      )
      const w = box.clientWidth / rem
      // Only a crossing of a threshold renders again.
      setWidth((held) =>
        held !== undefined && stage(held) === stage(w) ? held : w,
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [thresholdKey])
  // React Aria's Row drops `aria-current`, so the row carries `data-current`
  // and this sets the attribute on it, and on no other of this table's rows.
  // It commits rows after this component renders, so the body is watched too.
  useLayoutEffect(() => {
    const box = root.current!
    const mark = () => {
      for (const tr of box.querySelectorAll('tr')) {
        if (tr.closest('.mc-data-table') !== box) continue
        if (tr.hasAttribute('data-current'))
          tr.setAttribute('aria-current', 'true')
        else tr.removeAttribute('aria-current')
      }
    }
    mark()
    const observer = new MutationObserver(mark)
    observer.observe(box, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-current'],
    })
    return () => observer.disconnect()
  }, [])
  const narrow = width !== undefined && width < NARROW
  const t = useTableState(props, width)
  const table: DataTableView = { shown: new Set(t.shown.map((c) => c.key)) }
  // React Aria keeps a range's anchor on the Selection it reports; handing
  // back a plain Set would lose it, so the last one returns while it holds.
  const reported = useRef<Set<Value>>(undefined)
  const keys =
    reported.current &&
    reported.current.size === t.selected.length &&
    t.selected.every((k) => reported.current!.has(rowId(k)))
      ? reported.current
      : new Set(t.selected.map(rowId))
  const hintId = useId()
  const bandId = useId()
  const describedBy = (key: string) => `${hintId}-${key}`

  const first = Boolean(loading) && rows.length === 0
  const failed = error != null && !loading
  const held = rows.length > 0
  // The placeholder holds its minimum before the rows replace it, and a
  // refresh holds its dim and bar the same.
  const holding = useShownBusy(first)
  const waiting = first || holding
  const refreshing = Boolean(loading) && held
  const heldRefresh = useShownBusy(refreshing)
  const shown = !waiting && !(failed && !held) && t.paged.length > 0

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
      // Set here, not in `style`, so the server's markup carries no inline
      // style that style-src 'self' refuses.
      box.style.setProperty(
        '--mc-data-table-head',
        `${table.tHead?.offsetHeight ?? 0}px`,
      )
      const held = [
        ...(table.tHead?.querySelectorAll<HTMLElement>(
          '.mc-data-table-select, .mc-data-table-lead',
        ) ?? []),
      ].reduce((sum, th) => sum + th.offsetWidth, 0)
      box.style.setProperty('--mc-data-table-held', `${held}px`)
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
  /** Each row's collection key back to its key; a band's is not here. The
   *  selected keys are in it, so a selection of rows not loaded, on another
   *  page, survives a change; a loaded row's own key comes last and wins. */
  const ids = new Map(
    [...t.selected, ...rows.map(rowKey)].map((key) => [rowId(key), key]),
  )
  const open = (id: Value) => {
    const key = ids.get(String(id))
    const row = rows.find((r) => rowKey(r) === key)
    if (row) onOpen?.(row)
  }
  type Col = (typeof t.shown)[number]
  const cell = (c: Col, row: R) => {
    if (c.render) return <Own>{c.render(row, table)}</Own>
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

  const toggleName = (row: R) =>
    detailLabel
      ? detailLabel(row)
      : `Show detail for ${t.shown[0] ? t.text(t.shown[0], row) : rowKey(row)}`
  const bandSpan = t.shown.length + (selectable ? 1 : 0) + (detail ? 1 : 0)
  const details = new Map(
    (detail && shown ? t.paged : []).map((row) => [
      rowKey(row),
      detail!(row, table),
    ]),
  )
  const bands = [...details]
    .filter(([key, band]) => band !== null && t.expanded.includes(key))
    .map(([key]) => bandKey(key))

  const state = () => {
    if (failed && !held)
      return <ErrorState onRetry={onRetry}>{error}</ErrorState>
    if (waiting)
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
        (density === 'compact' || props.nested) && 'mc-data-table-compact',
        className,
      )}
      aria-busy={loading || undefined}
      data-openable={onOpen ? '' : undefined}
      data-narrow={narrow ? '' : undefined}
      data-nested={props.nested ? '' : undefined}
      data-current-bar={'current' in props ? '' : undefined}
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
        data-refreshing={refreshing || heldRefresh || undefined}
      >
        {onOpen && (
          <span id={hintId} hidden>
            {selectable
              ? 'Enter opens a row while none is selected.'
              : 'Enter opens a row.'}
            {detail && ' A row’s detail does not open.'}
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
        {held && <RefreshBar />}
        <Table
          aria-label={label}
          aria-describedby={onOpen ? hintId : undefined}
          className="mc-table"
          selectionMode={selectable ? 'multiple' : 'none'}
          disabledKeys={bands}
          disabledBehavior="selection"
          selectedKeys={keys}
          onSelectionChange={(next) => {
            reported.current = next === 'all' ? undefined : (next as Set<Value>)
            t.setSelected(
              next === 'all'
                ? [...new Set([...t.selected, ...t.paged.map(rowKey)])]
                : [...next].flatMap((id) => ids.get(String(id)) ?? []),
            )
          }}
          onRowAction={onOpen && open}
          sortDescriptor={t.sort}
          // A sort cuts: it changes which rows a page holds as well as their
          // order, a row arriving from another page has no box to fly from,
          // and a page of rows all crossing at once leaves none to follow.
          onSortChange={(d) =>
            t.sortTo({ column: String(d.column), direction: d.direction })
          }
        >
          <TableHeader>
            {detail && (
              <Column id={EXPAND} className="mc-data-table-expand">
                <span className="mc-data-table-said">Detail</span>
              </Column>
            )}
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
              'mc-data-table-body',
              arrival === 'arriving' && 'mc-data-table-arriving',
            )}
            renderEmptyState={state}
          >
            {(shown ? t.paged : []).flatMap((row, index) => {
              const key = rowKey(row)
              const band = details.get(key) ?? null
              const opened = band !== null && t.expanded.includes(key)
              const line = (
                <Row
                  key={rowId(key)}
                  id={rowId(key)}
                  data-current={props.current === key ? '' : undefined}
                >
                  {detail && (
                    <Cell className="mc-data-table-expand">
                      {band !== null && (
                        <Own>
                          <AriaButton
                            className="mc-data-table-toggle"
                            aria-label={toggleName(row)}
                            aria-expanded={opened}
                            aria-controls={
                              opened ? `${bandId}-${index}` : undefined
                            }
                            onPress={() => t.flip(key)}
                          >
                            <ChevronRightIcon />
                          </AriaButton>
                        </Own>
                      )}
                    </Cell>
                  )}
                  {selectable && (
                    <Cell className="mc-data-table-select">{selectBox}</Cell>
                  )}
                  {t.shown.map((c, i) => (
                    <Cell
                      key={c.key}
                      className={cn(
                        numeric(c),
                        i === 0 && 'mc-data-table-lead',
                      )}
                    >
                      {cell(c, row)}
                    </Cell>
                  ))}
                </Row>
              )
              return opened
                ? [
                    line,
                    <Row
                      key={bandKey(key)}
                      id={bandKey(key)}
                      className="mc-data-table-band"
                    >
                      <Cell colSpan={bandSpan} className="mc-data-table-detail">
                        <Band id={`${bandId}-${index}`}>{band}</Band>
                      </Cell>
                    </Row>,
                  ]
                : [line]
            })}
          </TableBody>
        </Table>
      </div>
      <Pager t={t} loading={first} />
    </div>
  )
}
