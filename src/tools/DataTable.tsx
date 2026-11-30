import { useId, useMemo, useState, type ReactNode } from 'react'
import { useFilter } from 'react-aria-components/Autocomplete'
import { useLocale } from 'react-aria-components/I18nProvider'
import {
  Cell,
  Column,
  Row,
  Table,
  TableBody,
  TableHeader,
} from 'react-aria-components/Table'
import { Button } from './Button.js'
import { cn } from './cn.js'
import { Field, Label, Select } from './form.js'
import { Menu } from './Menu.js'
import { SearchInput } from './SearchInput.js'
import { EmptyState, LoadingState } from './states.js'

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
}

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
  pageSize?: number
  defaultPageSize?: number
  onPageSizeChange?: (size: number) => void
  pageSizes?: number[]
  /** The keys of the columns shown. */
  visibleColumns?: string[]
  onVisibleColumnsChange?: (keys: string[]) => void
  /** Rows are on their way. */
  loading?: boolean
  /** What shows when `rows` is empty. */
  empty?: ReactNode
  className?: string
}

/** A state the caller holds when `controlled`, else kept here from `initial`;
 *  `onChange` hears it either way. */
function useHeld<T>(
  controlled: boolean,
  value: T,
  initial: T,
  onChange?: (next: T) => void,
) {
  const [own, setOwn] = useState(initial)
  return [
    controlled ? value : own,
    (next: T) => {
      if (!controlled) setOwn(next)
      onChange?.(next)
    },
  ] as const
}

const blank = (v: Value | undefined) => v === undefined || v === ''

/** Rows held in memory, filtered by one text match across the visible
 *  columns, sorted from a header, and paged, with a menu that shows and hides
 *  columns. Each state is controlled with its prop, else not. */
export function DataTable<R>(props: DataTableProps<R>) {
  const {
    label,
    rows,
    columns,
    rowKey,
    pageSizes = [10, 25, 50, 100],
    loading,
    empty,
    className,
  } = props
  const [sort, setSort] = useHeld(
    'sort' in props,
    props.sort,
    props.defaultSort,
    props.onSortChange,
  )
  const [filter, setFilter] = useHeld(
    props.filter !== undefined,
    props.filter ?? '',
    props.defaultFilter ?? '',
    props.onFilterChange,
  )
  const [pageSize, setPageSize] = useHeld(
    props.pageSize !== undefined,
    props.pageSize ?? 0,
    props.defaultPageSize ?? 25,
    props.onPageSizeChange,
  )
  const [visible, setVisible] = useHeld(
    props.visibleColumns !== undefined,
    props.visibleColumns ?? [],
    columns.filter((c) => !c.hidden).map((c) => c.key),
    props.onVisibleColumnsChange,
  )
  const [page, setPage] = useState(0)
  const filterId = useId()
  const { locale } = useLocale()
  const { contains } = useFilter({ sensitivity: 'base' })

  const shown = columns.filter((c) => visible.includes(c.key))
  const value = (c: DataTableColumn<R>, row: R): Value | undefined =>
    c.value ? c.value(row) : (row as Record<string, Value | undefined>)[c.key]

  const matched = filter
    ? rows.filter((row) =>
        shown.some((c) => contains(String(value(c, row) ?? ''), filter)),
      )
    : rows
  const collator = useMemo(
    () => new Intl.Collator(locale, { numeric: true }),
    [locale],
  )
  const by = sort && columns.find((c) => c.key === sort.column)
  const sorted =
    sort && by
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

  const last = Math.max(0, Math.ceil(sorted.length / pageSize) - 1)
  const at = Math.min(page, last)
  const first = at * pageSize
  const paged = sorted.slice(first, first + pageSize)

  const filterTo = (text: string) => {
    setFilter(text)
    setPage(0)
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
          aria-label="Filter rows"
          id={filterId}
          value={filter}
          onChange={filterTo}
        />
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
        <Table
          aria-label={label}
          className="mc-table"
          sortDescriptor={sort}
          onSortChange={(d) =>
            setSort({ column: String(d.column), direction: d.direction })
          }
        >
          <TableHeader>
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
              ) : rows.length === 0 ? (
                (empty ?? <EmptyState>No rows.</EmptyState>)
              ) : (
                <EmptyState
                  action={
                    <Button
                      variant="secondary"
                      onClick={() => {
                        filterTo('')
                        document.getElementById(filterId)?.focus()
                      }}
                    >
                      Clear filter
                    </Button>
                  }
                >
                  No rows match “{filter}”.
                </EmptyState>
              )
            }
          >
            {(loading ? [] : paged).map((row) => (
              <Row key={rowKey(row)} id={rowKey(row)}>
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
              setPage(0)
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
            : sorted.length
              ? `Rows ${first + 1}–${first + paged.length} of ${sorted.length}`
              : 'No rows'}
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
