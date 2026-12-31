import { Button } from '../../../input/Button.js'
import { Field, Label, Select } from '../../../input/form.js'
import type { TableState } from './state.js'
import { formatCount } from '../../../ground/count.js'

/** The page size, the range shown, and the turns; hidden while every row
 *  fits on one page at the smallest size. */
export function Pager<R>({
  t,
  loading,
}: {
  t: TableState<R>
  loading?: boolean
}) {
  if (t.count <= Math.min(t.pageSize, ...t.pageSizes)) return null
  const turn = (to: number, can: boolean) => ({
    'aria-disabled': !can || undefined,
    onClick: () => can && t.setPage(to),
  })
  return (
    <div className="mc-pager">
      <Field className="mc-pager-size">
        <Label>Rows per page</Label>
        <Select
          value={t.pageSize}
          onChange={(e) => t.setPageSize(Number(e.target.value))}
        >
          {t.pageSizes.map((n) => (
            <option key={n} value={n}>
              {formatCount(n)}
            </option>
          ))}
        </Select>
      </Field>
      <p role="status" className="mc-pager-status mc-numeric">
        {loading || !t.paged.length
          ? ''
          : `${formatCount(t.first + 1)}–${formatCount(t.first + t.paged.length)}`}
      </p>
      <Button
        variant="secondary"
        aria-label="Previous page"
        {...turn(t.at - 1, t.at > 0)}
      >
        Previous
      </Button>
      <Button
        variant="secondary"
        aria-label="Next page"
        {...turn(t.at + 1, t.at < t.last)}
      >
        Next
      </Button>
    </div>
  )
}
