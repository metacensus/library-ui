import { useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useFilter } from 'react-aria-components/Autocomplete'
import { useLocale } from 'react-aria-components/I18nProvider'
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
import { Field, Label, Select } from '../../input/form.js'
import { Menu } from '../../containers/app/Menu.js'
import { SearchInput } from '../../input/app/SearchInput.js'
import { EmptyState, LoadingState } from '../../status/states.js'

type Value = string | number

export type DataTableColumn<R> = {
  key: string
  /** Its header, and its item in the column menu. */
  header: string
  /** What it sorts and filters by, and shows by default; `row[key]` unless set. */
  value?: (row: R) => Value
  /** What its cell shows, where that differs from `value`. */
  render?: (row: R) => ReactNode
  sortable?: boolean
  /** Hidden until the column menu shows it. */
  hidden?: boolean
  /** Offers a filter by this column's values in the toolbar: `true` derives
   *  them from `rows`, an array gives them (in server mode, give them). */
  facet?: true | string[]
}

/** Each faceted column's chosen values; a row passes when its value is one of
 *  them, for every column with a choice. */
export type DataTableFacets = Record<string, string[]>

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
  /** Rows select, by a checkbox column. */
  selectable?: boolean
  selected?: Value[]
  defaultSelected?: Value[]
  onSelectedChange?: (keys: Value[]) => void
  /** A click on a row, or Enter, opens it. */
  onOpen?: (row: R) => void
  /** Zero-based. */
  page?: number
  defaultPage?: number
  onPageChange?: (page: number) => void
  /** Every row's count on the server; `rows` is then the current page, shown as given. */
  total?: number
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
 *  match across the visible columns and by each faceted column's values,
 *  sorted from a header, selected, opened, and paged, with a menu that shows
 *  and hides columns. Each state is controlled with its prop, else not. */
export function DataTable<R>(props: DataTableProps<R>) {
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
    total,
  } = props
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
  const [selected, setSelected] = useHeld(
    props.selected,
    props.defaultSelected ?? [],
    props.onSelectedChange,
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
    selected.every((k) => reported.current!.has(k))
      ? reported.current
      : new Set(selected)
  const filterId = useId()
  const hintId = useId()
  const { locale } = useLocale()
  const { contains } = useFilter({ sensitivity: 'base' })

  const shown = columns.filter((c) => visible.includes(c.key))
  const value = (c: DataTableColumn<R>, row: R): Value | undefined =>
    c.value ? c.value(row) : (row as Record<string, Value | undefined>)[c.key]

  const collator = useMemo(
    () => new Intl.Collator(locale, { numeric: true }),
    [locale],
  )
  const chosen = columns.filter((c) => facets[c.key]?.length)
  const faceted =
    !served && chosen.length
      ? rows.filter((row) =>
          chosen.every((c) =>
            facets[c.key]!.includes(String(value(c, row) ?? '')),
          ),
        )
      : rows
  const matched =
    !served && filter
      ? faceted.filter((row) =>
          shown.some((c) => contains(String(value(c, row) ?? ''), filter)),
        )
      : faceted
  const by = sort && columns.find((c) => c.key === sort.column)
  const sorted =
    !served && sort && by
      ? [...matched].sort((a, b) => {
          const [x, y] = [value(by, a), value(by, b)]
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
  const narrowed = Boolean(filter) || chosen.length > 0

  const toFirst = () => {
    if (page !== 0) setPage(0)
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
  const options = (c: DataTableColumn<R>) =>
    c.facet === true
      ? [
          ...new Set(
            rows.map((r) => String(value(c, r) ?? '')).filter(Boolean),
          ),
        ].sort(collator.compare)
      : (c.facet ?? [])
  const open = (key: Value) => {
    const row = rows.find((r) => rowKey(r) === key)
    if (row) onOpen?.(row)
  }
  const show = (keys: string[]) => {
    setVisible(keys)
    if (sort && !keys.includes(sort.column)) setSort(undefined)
  }
  const turn = (to: number, can: boolean) => ({
    'aria-disabled': !can || undefined,
    onClick: () => can && setPage(to),
  })

  return (
    <div
      className={cn('mc-data-table', className)}
      aria-busy={loading || undefined}
    >
      <div className="mc-data-table-toolbar">
        <SearchInput
          aria-label={filterLabel || 'Filter rows'}
          id={filterId}
          value={filter}
          onChange={filterTo}
        />
        {columns.some((c) => c.facet) && (
          <div className="mc-data-table-facets">
            {columns
              .filter((c) => c.facet)
              .map((c) => (
                <Menu
                  key={c.key}
                  trigger={
                    facets[c.key]?.length
                      ? `${c.header} (${facets[c.key]!.length})`
                      : c.header
                  }
                  items={options(c).map((v) => ({ id: v, label: v }))}
                  selected={facets[c.key] ?? []}
                  onSelectionChange={(values) => facetTo(c.key, values)}
                />
              ))}
          </div>
        )}
        <Menu
          trigger="Columns"
          align="end"
          items={columns.map((c) => ({
            id: c.key,
            label: c.header,
            disabled: visible.length === 1 && visible[0] === c.key,
          }))}
          selected={visible}
          onSelectionChange={show}
        />
      </div>
      <div className="mc-data-table-scroll">
        {onOpen && (
          <span id={hintId} hidden>
            {selectable
              ? 'Enter opens a row while none is selected.'
              : 'Enter opens a row.'}
          </span>
        )}
        <Table
          aria-label={label}
          aria-describedby={onOpen ? hintId : undefined}
          className="mc-table"
          selectionMode={selectable ? 'multiple' : 'none'}
          selectedKeys={keys}
          onSelectionChange={(next) => {
            reported.current = next === 'all' ? undefined : (next as Set<Value>)
            setSelected(
              next === 'all'
                ? [...new Set([...selected, ...paged.map(rowKey)])]
                : [...next],
            )
          }}
          onRowAction={onOpen && open}
          sortDescriptor={sort}
          onSortChange={(d) =>
            setSort({ column: String(d.column), direction: d.direction })
          }
        >
          <TableHeader>
            {selectable && (
              <Column id={SELECT} className="mc-data-table-select">
                {selectBox}
              </Column>
            )}
            {shown.map((c, i) => (
              <Column
                key={c.key}
                id={c.key}
                isRowHeader={i === 0}
                allowsSorting={c.sortable}
              >
                {c.header}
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
                        toFirst()
                        document.getElementById(filterId)?.focus()
                      }}
                    >
                      {chosen.length ? 'Clear filters' : 'Clear filter'}
                    </Button>
                  }
                >
                  {chosen.length
                    ? 'No rows match the filters.'
                    : `No rows match “${filter}”.`}
                </EmptyState>
              )
            }
          >
            {(loading ? [] : paged).map((row) => (
              <Row key={rowKey(row)} id={rowKey(row)}>
                {selectable && (
                  <Cell className="mc-data-table-select">{selectBox}</Cell>
                )}
                {shown.map((c) => (
                  <Cell key={c.key}>{c.render?.(row) ?? value(c, row)}</Cell>
                ))}
              </Row>
            ))}
          </TableBody>
        </Table>
      </div>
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
    </div>
  )
}
