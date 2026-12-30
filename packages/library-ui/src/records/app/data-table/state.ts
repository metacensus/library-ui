import { useMemo, useState } from 'react'
import { useFilter } from 'react-aria-components/Autocomplete'
import { useLocale } from 'react-aria-components/I18nProvider'
import { usePressableStyle } from '../../../ground/app/pressable.js'
import type {
  DataTableColumn,
  DataTableFacets,
  DataTableProps,
  DataTableSort,
  DataTableTextFilters,
  Value,
} from '../DataTable.js'

/** A state controlled with its prop, else held here. */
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

/** One thing narrowing the rows: its chip's words, how the no-match message
 *  names it, and what clears it. */
export type Narrowing = {
  key: string
  label: string
  said: string
  clear: () => void
}

/** Every held state of a DataTable, the rows it passes, sorts and pages, and
 *  the changes that keep them in step: a change that narrows or reorders the
 *  rows returns to the first page. `width` is the table's own, in rem, once
 *  measured: a column's `hideBelow` reads it. */
export function useTableState<R>(props: DataTableProps<R>, width?: number) {
  usePressableStyle()
  const { rows, columns, total, pageSizes = [10, 25, 50, 100] } = props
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
  const [facets, setFacets] = useHeld<DataTableFacets>(
    props.facets,
    props.defaultFacets ?? {},
    props.onFacetsChange,
  )
  const [texts, setTexts] = useHeld<DataTableTextFilters>(
    props.textFilters,
    props.defaultTextFilters ?? {},
    props.onTextFiltersChange,
  )
  const [selected, setSelected] = useHeld<Value[]>(
    props.selected,
    props.defaultSelected ?? [],
    props.onSelectedChange,
  )
  const [expanded, setExpanded] = useHeld<Value[]>(
    props.expanded,
    props.defaultExpanded ?? [],
    props.onExpandedChange,
  )
  const [page, setPage] = useHeld(
    props.page,
    props.defaultPage ?? 0,
    props.onPageChange,
  )
  const { locale } = useLocale()
  const { contains } = useFilter({ sensitivity: 'base' })
  const collator = useMemo(
    () => new Intl.Collator(locale, { numeric: true }),
    [locale],
  )

  const squeezed = columns.filter(
    (c) =>
      c.hideBelow !== undefined && width !== undefined && width < c.hideBelow,
  )
  const fit = squeezed.map((c) => c.key).join(',')
  // A menu choice made while columns are width-hidden holds for that fit.
  const [chosenFit, setChosenFit] = useState<{ fit: string; keys: string[] }>()
  if (chosenFit && chosenFit.fit !== fit) setChosenFit(undefined)
  const choice = chosenFit?.fit === fit && fit ? chosenFit : undefined
  /** The columns drawn now. */
  const shown = choice
    ? columns.filter((c) => choice.keys.includes(c.key))
    : columns.filter((c) => visible.includes(c.key) && !squeezed.includes(c))
  /** The columns the menu shows, drawn or hidden by the width alone: what the
   *  row search and the Filters panel read never depends on the width. */
  const listed = columns.filter(
    (c) =>
      shown.includes(c) || (squeezed.includes(c) && visible.includes(c.key)),
  )
  const value = (c: DataTableColumn<R>, row: R): Value | undefined =>
    c.value ? c.value(row) : (row as Record<string, Value | undefined>)[c.key]
  const sortValue = (c: DataTableColumn<R>, row: R): Value | undefined =>
    c.sortValue ? c.sortValue(row) : value(c, row)
  const text = (c: DataTableColumn<R>, row: R) => String(value(c, row) ?? '')
  const chosen = columns.filter((c) => facets[c.key]?.length)
  const texted = columns.filter((c) => c.textFilter && !c.facet && texts[c.key])
  /** Whether a row passes the row search, the text filters and every facet
   *  but that of the column `except`. */
  const passes = (row: R, except?: string) =>
    chosen.every(
      (c) => c.key === except || facets[c.key]!.includes(text(c, row)),
    ) &&
    texted.every((c) => contains(text(c, row), texts[c.key]!)) &&
    (!filter || listed.some((c) => contains(text(c, row), filter)))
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
  /** Clears every column's filter, and with `search` the row search too. */
  const clearAll = (search: boolean) => {
    if (search && filter) setFilter('')
    if (chosen.length) setFacets({})
    if (texted.length) setTexts({})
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
  const show = (keys: string[]) => {
    if (fit) setChosenFit({ fit, keys })
    else setVisible(keys)
    // A column the menu hides takes its sort and filters with it; one the
    // width hides keeps them.
    const gone = shown.map((c) => c.key).filter((k) => !keys.includes(k))
    const sortGone = sort && gone.includes(sort.column)
    if (sortGone) setSort(undefined)
    const without = <T>(held: Record<string, T>) =>
      Object.fromEntries(
        Object.entries(held).filter(([k]) => !gone.includes(k)),
      )
    const facetGone = gone.some((k) => facets[k]?.length)
    const textGone = gone.some((k) => texts[k])
    if (facetGone) setFacets(without(facets))
    if (textGone) setTexts(without(texts))
    if (sortGone || facetGone || textGone) toFirst()
  }

  /** What narrows the rows, in the toolbar's order: the search, then each
   *  column's filter. */
  const narrowing: Narrowing[] = [
    ...(filter
      ? [
          {
            key: '',
            label: `Contains “${filter}”`,
            said: `“${filter}”`,
            clear: () => filterTo(''),
          },
        ]
      : []),
    ...columns.flatMap((c): Narrowing[] => {
      const values = facets[c.key]
      if (values?.length)
        return [
          {
            key: c.key,
            label: `${c.header}: ${values.length === 1 ? values[0] : `${values.length} values`}`,
            said: `${c.header}: ${values.join(' or ')}`,
            clear: () => facetTo(c.key, []),
          },
        ]
      if (texted.includes(c))
        return [
          {
            key: c.key,
            label: `${c.header} contains “${texts[c.key]}”`,
            said: `${c.header} containing “${texts[c.key]}”`,
            clear: () => textTo(c.key, ''),
          },
        ]
      return []
    }),
  ]

  return {
    served,
    pageSizes,
    sort,
    sortTo,
    filter,
    filterTo,
    pageSize,
    setPageSize: (size: number) => {
      setPageSize(size)
      toFirst()
    },
    visible,
    show,
    facets,
    facetTo,
    texts,
    textTo,
    clearAll,
    selected,
    setSelected,
    expanded,
    /** Opens a row's band, or closes it. */
    flip: (key: Value) =>
      setExpanded(
        expanded.includes(key)
          ? expanded.filter((k) => k !== key)
          : [...expanded, key],
      ),
    setPage,
    shown,
    listed,
    value,
    text,
    options,
    countsOf,
    /** The rows that pass, every page of them, in memory. */
    sorted,
    count,
    last,
    at,
    first,
    paged,
    /** Columns with a filter of their own. */
    filtering: chosen.length + texted.length,
    narrowing,
    locale,
  }
}

export type TableState<R> = ReturnType<typeof useTableState<R>>
