import {
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from 'react'
import { useFilter } from 'react-aria-components/Autocomplete'
import { useLocale } from 'react-aria-components/I18nProvider'
import { Button as AriaButton } from 'react-aria-components/Button'
import { Checkbox } from 'react-aria-components/Checkbox'
import { Dialog, DialogTrigger, Popover } from 'react-aria-components/Popover'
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
import { cn } from '../../ground/cn.js'
import { ChevronRightIcon } from '../../glyphs/icons/ChevronRightIcon.js'
import { Field, Label, Select } from '../../input/form.js'
import { Menu } from '../../containers/app/Menu.js'
import { panel } from '../../input/app/panel.js'
import { ChoiceGroup } from '../../input/choice.js'
import { SegmentedControl } from '../../input/SegmentedControl.js'
import { SearchInput } from '../../input/app/SearchInput.js'
import { EmptyState, LoadingState } from '../../status/states.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import { OverlayScope, useOverlayState } from '../../ground/app/overlay.js'

type Value = string | number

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
  /** Its header, and its item in the column menu. */
  header: string
  /** What it filters and shows by default, and sorts by unless `sortValue` is
   *  set; `row[key]` unless set. */
  value?: (row: R) => Value
  /** What it sorts by, where that differs from `value`; `value` still filters and shows. */
  sortValue?: (row: R) => Value
  /** What its cell shows, where that differs from `value`. */
  render?: (row: R, table: DataTableView) => ReactNode
  sortable?: boolean
  /** Hidden until the column menu shows it. */
  hidden?: boolean
  /** Not drawn while the table is narrower than this many rem; the column
   *  menu still lists it, and its sort and filters still apply. */
  hideBelow?: number
  /** What the column holds, shown from its header and read as its header's
   *  description. */
  description?: string
  /** Filters from its header by its values: `true` derives them from `rows`,
   *  an array gives them (in server mode, give them). */
  facet?: true | string[]
  /** Each facet value's row count, shown beside it. DataTable counts rows in
   *  memory; with `total`, give them, or none show. */
  facetCounts?: Record<string, number>
  /** Filters from its header by text its value contains, ignoring case and
   *  accents. A column with `facet` filters by its values instead. */
  textFilter?: boolean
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

type DataTableProps<R> = {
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
  /** What the filter's input is named, for what the rows are; `Filter rows` unless set or empty. */
  filterLabel?: string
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
   *  with `total`, `rows` as given. */
  actions?: (shown: readonly R[]) => ReactNode
  /** `compact` for a table nested in another's detail: tighter rows, and
   *  chrome only where it has work to do. */
  density?: 'default' | 'compact'
  /** The key of the row a reader is returning to, drawn and announced as
   *  current; given at all, every row reserves its bar, so none shifts. */
  current?: Value
  loading?: boolean
  /** What shows when `rows` is empty. */
  empty?: ReactNode
  className?: string
}

function useHeld<T>(
  value: T | undefined,
  initial: T,
  onChange?: (next: T) => void,
  controlled = value !== undefined,
) {
  const [own, setOwn] = useState(initial)
  return [
    controlled ? (value as T) : own,
    (next: T) => {
      if (!controlled) setOwn(next)
      onChange?.(next)
    },
  ] as const
}

const blank = (v: Value | undefined) => v === undefined || v === ''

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
/** A header's panel, one popover in the overlay stack: a `Popover` or `Menu`
 *  in its body opens focus mode over it. */
function HeaderPanel({ children }: { children: ReactNode }) {
  const id = useId()
  return (
    <DialogTrigger {...useOverlayState('popover', id)}>
      <OverlayScope value={{ id, kind: 'popover' }}>{children}</OverlayScope>
    </DialogTrigger>
  )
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

/** Rows held in memory, or paged from a server (`total`), filtered by one text
 *  match across the visible columns and, from each column's header, by its
 *  values or its text, sorted from a header, selected, opened, and paged, with
 *  a menu that shows and hides columns. A column that filters or describes
 *  itself opens a panel from its header. Each state is controlled with its
 *  prop, else not. */
export function DataTable<R>(props: DataTableProps<R>) {
  usePressableStyle()
  const {
    label,
    filterLabel,
    rows,
    columns,
    rowKey,
    pageSizes = [10, 25, 50, 100],
    loading,
    empty,
    className,
    selectable,
    onOpen,
    detail,
    detailLabel,
    total,
    actions,
    density,
    current,
  } = props
  const compact = density === 'compact'
  const served = total !== undefined
  const [sort, setSort] = useHeld(
    props.sort,
    props.defaultSort,
    props.onSortChange,
    'sort' in props,
  )
  const [filter, setFilter] = useHeld(
    props.filter,
    props.defaultFilter ?? '',
    props.onFilterChange,
  )
  const [pageSize, setPageSize] = useHeld(
    props.pageSize,
    props.defaultPageSize ?? 25,
    props.onPageSizeChange,
  )
  const [visible, setVisible] = useHeld(
    props.visibleColumns,
    columns.filter((c) => !c.hidden).map((c) => c.key),
    props.onVisibleColumnsChange,
  )
  const [facets, setFacets] = useHeld(
    props.facets,
    props.defaultFacets ?? {},
    props.onFacetsChange,
  )
  const [texts, setTexts] = useHeld(
    props.textFilters,
    props.defaultTextFilters ?? {},
    props.onTextFiltersChange,
  )
  const [selected, setSelected] = useHeld(
    props.selected,
    props.defaultSelected ?? [],
    props.onSelectedChange,
  )
  const [expanded, setExpanded] = useHeld(
    props.expanded,
    props.defaultExpanded ?? [],
    props.onExpandedChange,
  )
  const [page, setPage] = useHeld(
    props.page,
    props.defaultPage ?? 0,
    props.onPageChange,
  )
  // React Aria keeps a range's anchor on the Selection it reports; handing
  // back a plain Set would lose it, so the last one returns while it holds.
  const reported = useRef<Set<Value>>(undefined)
  const keys =
    reported.current &&
    reported.current.size === selected.length &&
    selected.every((k) => reported.current!.has(rowId(k)))
      ? reported.current
      : new Set(selected.map(rowId))
  const filterId = useId()
  const filterName = filterLabel || 'Filter rows'
  const hintId = useId()
  const bandId = useId()
  const describedBy = (c: DataTableColumn<R>) =>
    `${hintId}-${columns.indexOf(c)}`
  const { locale } = useLocale()
  const { contains } = useFilter({ sensitivity: 'base' })

  const rootRef = useRef<HTMLDivElement>(null)
  const thresholds = [
    ...new Set([NARROW, ...columns.flatMap((c) => c.hideBelow ?? [])]),
  ]
  const thresholdKey = thresholds.join(',')
  // The server and the first render draw every column; the measure below
  // lands before the first paint.
  const [width, setWidth] = useState<number>()
  useLayoutEffect(() => {
    const root = rootRef.current!
    const steps = thresholdKey.split(',').map(Number)
    const stage = (w: number) => steps.filter((t) => w < t).length
    const measure = () => {
      const rem = parseFloat(
        getComputedStyle(document.documentElement).fontSize,
      )
      const w = root.clientWidth / rem
      // Only a crossing of a threshold renders again.
      setWidth((held) =>
        held !== undefined && stage(held) === stage(w) ? held : w,
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    return () => observer.disconnect()
  }, [thresholdKey])
  // React Aria's Row drops `aria-current`, so the row carries `data-current`
  // and this sets the attribute on it, and on no other of this table's rows.
  // It commits rows after this component renders, so the body is watched too.
  useLayoutEffect(() => {
    const root = rootRef.current!
    const mark = () => {
      for (const tr of root.querySelectorAll('tr')) {
        if (tr.closest('.mc-data-table') !== root) continue
        if (tr.hasAttribute('data-current'))
          tr.setAttribute('aria-current', 'true')
        else tr.removeAttribute('aria-current')
      }
    }
    mark()
    const observer = new MutationObserver(mark)
    observer.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-current'],
    })
    return () => observer.disconnect()
  }, [])
  const narrow = width !== undefined && width < NARROW
  const squeezed = columns.filter(
    (c) =>
      c.hideBelow !== undefined && width !== undefined && width < c.hideBelow,
  )
  const fit = squeezed.map((c) => c.key).join(',')
  // A menu choice made while columns are width-hidden holds for that fit.
  const [chosenFit, setChosenFit] = useState<{ fit: string; keys: string[] }>()
  if (chosenFit && chosenFit.fit !== fit) setChosenFit(undefined)
  const choice = chosenFit?.fit === fit && fit ? chosenFit : undefined
  const drawn = choice
    ? columns.filter((c) => choice.keys.includes(c.key))
    : columns.filter((c) => visible.includes(c.key) && !squeezed.includes(c))
  // What the row search reads never depends on the width.
  const searched = columns.filter(
    (c) =>
      drawn.includes(c) || (squeezed.includes(c) && visible.includes(c.key)),
  )
  const table: DataTableView = { shown: new Set(drawn.map((c) => c.key)) }
  const value = (c: DataTableColumn<R>, row: R): Value | undefined =>
    c.value ? c.value(row) : (row as Record<string, Value | undefined>)[c.key]

  const sortValue = (c: DataTableColumn<R>, row: R): Value | undefined =>
    c.sortValue ? c.sortValue(row) : value(c, row)

  const collator = useMemo(
    () => new Intl.Collator(locale, { numeric: true }),
    [locale],
  )
  const chosen = columns.filter((c) => facets[c.key]?.length)
  const filters = (c: DataTableColumn<R>) => c.facet || c.textFilter
  const texted = columns.filter((c) => c.textFilter && !c.facet && texts[c.key])
  const isFiltered = (c: DataTableColumn<R>) =>
    Boolean(facets[c.key]?.length || texted.includes(c))
  const text = (c: DataTableColumn<R>, row: R) => String(value(c, row) ?? '')
  /** Whether a row passes the row search, the text filters and every facet
   *  but that of the column `except`. */
  const passes = (row: R, except?: string) =>
    chosen.every(
      (c) => c.key === except || facets[c.key]!.includes(text(c, row)),
    ) &&
    texted.every((c) => contains(text(c, row), texts[c.key]!)) &&
    (!filter || searched.some((c) => contains(text(c, row), filter)))
  const matched = served ? rows : rows.filter((row) => passes(row))
  const by = sort && columns.find((c) => c.key === sort.column)
  const sorted: readonly R[] =
    !served && sort && by
      ? [...matched].sort((a, b) => {
          const [x, y] = [sortValue(by, a), sortValue(by, b)]
          // Blank values sort last in either direction.
          if (blank(x) || blank(y)) return Number(blank(x)) - Number(blank(y))
          const order =
            typeof x === 'number' && typeof y === 'number'
              ? x - y
              : collator.compare(String(x), String(y))
          return sort.direction === 'descending' ? -order : order
        })
      : matched

  const count = served ? total : sorted.length
  const last = Math.max(0, Math.ceil(count / pageSize) - 1)
  const at = Math.min(page, last)
  const first = at * pageSize
  const paged = served ? rows : sorted.slice(first, first + pageSize)
  const byColumn = chosen.length > 0 || texted.length > 0
  const narrowed = Boolean(filter) || byColumn

  const toFirst = () => {
    if (page !== 0) setPage(0)
  }
  const sortTo = (next: DataTableSort | undefined) => {
    setSort(next)
    toFirst()
  }
  const filterTo = (text: string) => {
    setFilter(text)
    toFirst()
  }
  const facetTo = (key: string, values: string[]) => {
    setFacets(
      Object.fromEntries(
        Object.entries({ ...facets, [key]: values }).filter(
          ([, v]) => v.length,
        ),
      ),
    )
    toFirst()
  }
  const textTo = (key: string, text: string) => {
    setTexts(
      Object.fromEntries(
        Object.entries({ ...texts, [key]: text }).filter(([, v]) => v),
      ),
    )
    toFirst()
  }
  const clearColumn = (key: string) => {
    if (facets[key]?.length) facetTo(key, [])
    if (texts[key]) textTo(key, '')
  }
  const options = (c: DataTableColumn<R>) =>
    c.facet === true
      ? [
          ...new Set(
            rows.map((r) => String(value(c, r) ?? '')).filter(Boolean),
          ),
        ].sort(collator.compare)
      : (c.facet ?? [])
  /** A facet value's rows: counted in memory, else as given, if at all. */
  const countsOf = (
    c: DataTableColumn<R>,
  ): Record<string, number> | undefined => {
    if (served) return c.facetCounts
    const tally: Record<string, number> = {}
    for (const v of options(c)) tally[v] = 0
    for (const row of rows)
      if (passes(row, c.key)) {
        const v = text(c, row)
        if (v in tally) tally[v]!++
      }
    return tally
  }
  /** Each row's collection key back to its key; a band's is not here. The
   *  selected keys are in it, so a selection of rows not loaded, on another
   *  page, survives a change; a loaded row's own key comes last and wins. */
  const ids = new Map(
    [...selected, ...rows.map(rowKey)].map((key) => [rowId(key), key]),
  )
  const open = (id: Value) => {
    const key = ids.get(String(id))
    const row = rows.find((r) => rowKey(r) === key)
    if (row) onOpen?.(row)
  }
  const show = (keys: string[]) => {
    if (fit) setChosenFit({ fit, keys })
    else setVisible(keys)
    // A column the menu hides takes its sort and filters with it; one the
    // width hides keeps them.
    const gone = drawn.map((c) => c.key).filter((k) => !keys.includes(k))
    const sortGone = sort && gone.includes(sort.column)
    if (sortGone) setSort(undefined)
    const without = <T,>(held: Record<string, T>) =>
      Object.fromEntries(
        Object.entries(held).filter(([k]) => !gone.includes(k)),
      )
    const facetGone = gone.some((k) => facets[k]?.length)
    const textGone = gone.some((k) => texts[k])
    if (facetGone) setFacets(without(facets))
    if (textGone) setTexts(without(texts))
    if (sortGone || facetGone || textGone) toFirst()
  }
  const flip = (key: Value) =>
    setExpanded(
      expanded.includes(key)
        ? expanded.filter((k) => k !== key)
        : [...expanded, key],
    )
  const turn = (to: number, can: boolean) => ({
    'aria-disabled': !can || undefined,
    onClick: () => can && setPage(to),
  })

  const held = columns.filter((c) => !drawn.includes(c) && isFiltered(c))

  const toggleName = (row: R) =>
    detailLabel
      ? detailLabel(row)
      : `Show detail for ${drawn[0] ? text(drawn[0], row) : rowKey(row)}`
  const bandSpan = drawn.length + (selectable ? 1 : 0) + (detail ? 1 : 0)
  const details = new Map(
    (detail && !loading ? paged : []).map((row) => [
      rowKey(row),
      detail!(row, table),
    ]),
  )
  const bands = [...details]
    .filter(([key, band]) => band !== null && expanded.includes(key))
    .map(([key]) => bandKey(key))

  const body = (c: DataTableColumn<R>) => {
    const counts = c.facet ? countsOf(c) : undefined
    return (
      <>
        {c.description && (
          <p className="mc-data-table-description">{c.description}</p>
        )}
        {c.sortable && (
          <SegmentedControl
            label="Sort"
            options={[
              { value: 'ascending', label: 'Ascending' },
              { value: 'descending', label: 'Descending' },
            ]}
            value={sort?.column === c.key ? sort.direction : null}
            onChange={(direction) => sortTo({ column: c.key, direction })}
          />
        )}
        {c.facet ? (
          <ChoiceGroup<string>
            label="Filter"
            multiple
            value={facets[c.key] ?? []}
            onChange={(values) =>
              // Held values outside the options stay, as the menu kept them.
              facetTo(c.key, [
                ...values,
                ...(facets[c.key] ?? []).filter((v) => !options(c).includes(v)),
              ])
            }
          >
            {(control, id) => (
              <div className="mc-data-table-values">
                {options(c).map((v, i) => {
                  const n = counts?.[v]
                  return (
                    <label key={v} className="mc-choice">
                      {control(
                        {
                          value: v,
                          label: v,
                          description: n,
                        },
                        i,
                        { className: 'mc-choice-input' },
                      )}
                      <span id={id(i, 'label')}>{v}</span>
                      {n !== undefined && (
                        <span
                          id={id(i, 'description')}
                          className="mc-data-table-count"
                        >
                          {n}
                        </span>
                      )}
                    </label>
                  )
                })}
              </div>
            )}
          </ChoiceGroup>
        ) : (
          c.textFilter && (
            <SearchInput
              label="Contains"
              value={texts[c.key] ?? ''}
              onChange={(text) => textTo(c.key, text)}
            />
          )
        )}
        {filters(c) && (
          <Button
            variant="secondary"
            aria-disabled={!isFiltered(c) || undefined}
            onClick={() => isFiltered(c) && clearColumn(c.key)}
          >
            Clear filter
          </Button>
        )}
      </>
    )
  }

  // A compact table draws the search, Columns and the pager only where they
  // have work to do.
  const withSearch =
    !compact || (served ? total : rows.length) > pageSize || Boolean(filter)
  const withColumns = !compact || columns.some((c) => c.hidden)
  const toolbar =
    withSearch || withColumns || actions !== undefined || held.length > 0

  return (
    <div
      ref={rootRef}
      className={cn('mc-data-table', className)}
      aria-busy={loading || undefined}
      data-narrow={narrow ? '' : undefined}
      data-density={compact ? 'compact' : undefined}
      data-current-bar={'current' in props ? '' : undefined}
    >
      {toolbar && (
        <div className="mc-data-table-toolbar">
          {withSearch && (
            <SearchInput
              aria-label={filterName}
              placeholder={filterName}
              id={filterId}
              value={filter}
              onChange={filterTo}
            />
          )}
          {actions?.(sorted)}
          {withColumns && (
            <Menu
              trigger="Columns"
              align="end"
              items={columns.map((c) => ({
                id: c.key,
                label: c.header,
                disabled: drawn.length === 1 && drawn[0]!.key === c.key,
              }))}
              selected={drawn.map((c) => c.key)}
              onSelectionChange={show}
            />
          )}
          {held.map((c) => (
            <span key={c.key} className="mc-data-table-held">
              {c.header}:{' '}
              {facets[c.key]?.length ? facets[c.key]!.join(', ') : texts[c.key]}
              <Button
                variant="secondary"
                aria-label={`Clear ${c.header} filter`}
                onClick={() => clearColumn(c.key)}
              >
                Clear
              </Button>
            </span>
          ))}
        </div>
      )}
      <div className="mc-data-table-scroll">
        {onOpen && (
          <span id={hintId} hidden>
            {selectable
              ? 'Enter opens a row while none is selected.'
              : 'Enter opens a row.'}
            {detail && ' A row’s detail does not open.'}
          </span>
        )}
        {drawn.map(
          (c) =>
            c.description && (
              <span key={c.key} id={describedBy(c)} hidden>
                {c.description}
              </span>
            ),
        )}
        <Table
          aria-label={label}
          aria-describedby={onOpen ? hintId : undefined}
          className="mc-table"
          selectionMode={selectable ? 'multiple' : 'none'}
          disabledKeys={bands}
          disabledBehavior="selection"
          selectedKeys={keys}
          onSelectionChange={(next) => {
            reported.current = next === 'all' ? undefined : next
            setSelected(
              next === 'all'
                ? [...new Set([...selected, ...paged.map(rowKey)])]
                : [...next].flatMap((id) => ids.get(String(id)) ?? []),
            )
          }}
          onRowAction={onOpen && open}
          sortDescriptor={sort}
          onSortChange={(d) =>
            sortTo({ column: String(d.column), direction: d.direction })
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
            {drawn.map((c, i) => (
              <Column
                key={c.key}
                id={c.key}
                isRowHeader={i === 0}
                allowsSorting={c.sortable}
              >
                {filters(c) || c.description ? (
                  <HeaderPanel>
                    <AriaButton
                      className="mc-data-table-head"
                      aria-haspopup="dialog"
                      aria-describedby={
                        c.description ? describedBy(c) : undefined
                      }
                      data-described={c.description ? '' : undefined}
                      data-filtered={isFiltered(c) ? '' : undefined}
                    >
                      {c.header}
                      {filters(c) && (
                        <span className="mc-data-table-chosen" aria-hidden>
                          {facets[c.key]?.length || null}
                        </span>
                      )}
                      {isFiltered(c) && (
                        <span className="mc-data-table-said">, filtered</span>
                      )}
                    </AriaButton>
                    <Popover
                      {...panel({
                        className: 'mc-data-table-panel',
                        surface: true,
                      })}
                    >
                      <Dialog aria-label={c.header}>{() => body(c)}</Dialog>
                    </Popover>
                  </HeaderPanel>
                ) : (
                  c.header
                )}
              </Column>
            ))}
          </TableHeader>
          <TableBody
            renderEmptyState={() =>
              loading ? (
                <LoadingState />
              ) : (served ? !narrowed : rows.length === 0) ? (
                (empty ?? <EmptyState>No rows.</EmptyState>)
              ) : (
                <EmptyState
                  action={
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setFilter('')
                        if (chosen.length) setFacets({})
                        if (texted.length) setTexts({})
                        toFirst()
                        document.getElementById(filterId)?.focus()
                      }}
                    >
                      {byColumn ? 'Clear filters' : 'Clear filter'}
                    </Button>
                  }
                >
                  {byColumn
                    ? 'No rows match the filters.'
                    : `No rows match “${filter}”.`}
                </EmptyState>
              )
            }
          >
            {(loading ? [] : paged).flatMap((row, index) => {
              const key = rowKey(row)
              const band = details.get(key) ?? null
              const open = band !== null && expanded.includes(key)
              const rowEl = (
                <Row
                  key={rowId(key)}
                  id={rowId(key)}
                  data-current={current === key ? '' : undefined}
                >
                  {detail && (
                    <Cell className="mc-data-table-expand">
                      {band !== null && (
                        <Own>
                          <AriaButton
                            className="mc-data-table-toggle"
                            aria-label={toggleName(row)}
                            aria-expanded={open}
                            aria-controls={
                              open ? `${bandId}-${index}` : undefined
                            }
                            onPress={() => flip(key)}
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
                  {drawn.map((c) => (
                    <Cell key={c.key}>
                      {c.render ? (
                        <Own>{c.render(row, table)}</Own>
                      ) : (
                        value(c, row)
                      )}
                    </Cell>
                  ))}
                </Row>
              )
              return open
                ? [
                    rowEl,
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
                : [rowEl]
            })}
          </TableBody>
        </Table>
      </div>
      {(!compact || last > 0 || selected.length > 0) && (
        <div className="mc-pager">
          <Field className="mc-pager-size">
            <Label>Rows per page</Label>
            <Select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value))
                toFirst()
              }}
            >
              {pageSizes.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </Field>
          <p role="status" className="mc-pager-status">
            {loading
              ? ''
              : `${
                  paged.length
                    ? `Rows ${first + 1}–${first + paged.length} of ${count}`
                    : 'No rows'
                }${selected.length ? `, ${selected.length} selected` : ''}`}
          </p>
          <Button
            variant="secondary"
            aria-label="Previous page"
            {...turn(at - 1, at > 0)}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            aria-label="Next page"
            {...turn(at + 1, at < last)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  )
}
