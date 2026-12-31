import { Menu } from '../../../containers/app/Menu.js'
import { Button } from '../../../input/Button.js'
import { SearchInput } from '../../../input/app/SearchInput.js'
import { Odometer } from '../../../motion/Odometer.js'
import { Swap } from '../../../motion/Swap.js'
import type { DataTableProps, Value } from '../DataTable.js'
import { rolled } from '../../rolled.js'
import { Filters } from './filters.js'
import type { TableState } from './state.js'

/** The default count, its numbers grouped in the locale. */
const counter = (locale: string) => {
  const number = new Intl.NumberFormat(locale).format
  return (shown: number, total: number) => {
    const rows = `${number(total)} ${total === 1 ? 'row' : 'rows'}`
    return shown === total ? rows : `${number(shown)} of ${rows}`
  }
}

/** The count, announced as it changes. */
function Count({ text, locale }: { text: string; locale: string }) {
  return (
    <p role="status" className="mc-data-table-total">
      <span>{rolled(text, locale)}</span>
    </p>
  )
}

/** The bar over the table: the toolbar, in serial order, or while rows are
 *  selected the selection bar, swapped in place. */
export function Bar<R>({
  t,
  props,
  ready,
  onUnpicked,
}: {
  t: TableState<R>
  props: DataTableProps<R>
  /** Whether the rows have arrived, so the count has something to say. */
  ready: boolean
  /** After Clear selection, whose button leaves with the bar. */
  onUnpicked: () => void
}) {
  const { filterLabel, filters, columns } = props
  const countLabel = props.countLabel ?? counter(t.locale)
  const total = t.served ? t.count : props.rows.length
  const picked = t.selected.length
  const withSearch =
    !props.nested ||
    total > Math.min(t.pageSize, ...t.pageSizes) ||
    Boolean(t.filter)
  const withColumns = !props.nested || columns.some((c) => c.hidden)
  if (
    props.nested &&
    !picked &&
    !withSearch &&
    !withColumns &&
    !props.actions &&
    !filters &&
    !t.listed.some((c) => c.facet || c.textFilter)
  )
    return null
  const toolbar = (
    <div className="mc-data-table-toolbar">
      {withSearch && (
        <div className="mc-data-table-search">
          <SearchInput
            label={filterLabel || 'Filter rows'}
            value={t.filter}
            onChange={t.filterTo}
            pending={t.served && Boolean(props.loading)}
          />
        </div>
      )}
      {filters}
      <Filters t={t} />
      {ready ? (
        <Count text={countLabel(t.count, total)} locale={t.locale} />
      ) : (
        <p role="status" className="mc-data-table-total" />
      )}
      {props.actions?.(t.sorted)}
      {withColumns && (
        <Menu
          trigger="Columns"
          align="end"
          items={columns.map((c) => ({
            id: c.key,
            label: c.header,
            disabled: t.shown.length === 1 && t.shown[0]!.key === c.key,
          }))}
          selected={t.shown.map((c) => c.key)}
          onSelectionChange={t.show}
        />
      )}
    </div>
  )
  return (
    <>
      <Swap value={picked ? 'selecting' : 'idle'} className="mc-data-table-bar">
        {picked ? (
          <Selection t={t} props={props} onUnpicked={onUnpicked} />
        ) : (
          toolbar
        )}
      </Swap>
      {/* Outside the swap, so a selection is announced as it changes. */}
      <p role="status" className="mc-visually-hidden">
        {picked ? `${picked} selected` : ''}
      </p>
    </>
  )
}

function Selection<R>({
  t,
  props,
  onUnpicked,
}: {
  t: TableState<R>
  props: DataTableProps<R>
  onUnpicked: () => void
}) {
  const { rowKey, selectionActions, onSelectAll } = props
  const countLabel = props.countLabel ?? counter(t.locale)
  const keys = t.selected
  const page = t.paged.map(rowKey)
  const whole = page.length > 0 && page.every((k) => keys.includes(k))
  // Served, only the caller knows the rows past this page.
  const more = t.served
    ? t.count > keys.length
    : t.sorted.some((r) => !keys.includes(rowKey(r)))
  const all =
    whole &&
    more &&
    (t.served
      ? onSelectAll
      : () =>
          t.setSelected([
            ...keys,
            ...t.sorted.map(rowKey).filter((k) => !keys.includes(k)),
          ]))
  return (
    <div className="mc-data-table-toolbar mc-data-table-selection">
      <p className="mc-data-table-picked">
        <span>
          <Odometer value={keys.length} locale={t.locale} /> selected
        </span>
      </p>
      {all && (
        <Button variant="text" size="compact" onClick={all}>
          Select all {countLabel(t.count, t.count)}
        </Button>
      )}
      {selectionActions && (
        <div className="mc-data-table-actions">{selectionActions(keys)}</div>
      )}
      <Button
        variant="secondary"
        className="mc-data-table-unpick"
        onClick={() => {
          t.setSelected([] as Value[])
          onUnpicked()
        }}
      >
        Clear selection
      </Button>
    </div>
  )
}
