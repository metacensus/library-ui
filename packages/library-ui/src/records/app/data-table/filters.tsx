import { useState } from 'react'
import { Chip } from '../../../containers/app/Chip.js'
import { Popover } from '../../../containers/app/Popover.js'
import { Button } from '../../../input/Button.js'
import { ChoiceGroup } from '../../../input/ChoiceGroup.js'
import { SearchInput } from '../../../input/app/SearchInput.js'
import type { DataTableColumn } from '../DataTable.js'
import type { TableState } from './state.js'
import { formatCount } from '../../../ground/count.js'

/** A facet lists this many values before its "Show all". */
const FEW = 8

function Facet<R>({ c, t }: { c: DataTableColumn<R>; t: TableState<R> }) {
  const [all, setAll] = useState(false)
  const options = t.options(c)
  const counts = t.countsOf(c)
  const held = t.facets[c.key] ?? []
  // A chosen value stays listed, wherever it falls in the order.
  const listed = all
    ? options
    : options.filter((v, i) => i < FEW || held.includes(v))
  return (
    <ChoiceGroup<string>
      label={c.header}
      multiple
      value={held}
      onChange={(values) =>
        // Held values outside the listed options stay.
        t.facetTo(c.key, [
          ...values,
          ...held.filter((v) => !listed.includes(v)),
        ])
      }
      className="mc-data-table-facet"
    >
      {(control, id) => (
        <>
          <div className="mc-data-table-values">
            {listed.map((v, i) => {
              const n = counts?.[v]
              return (
                <label key={v} className="mc-choice">
                  {control({ value: v, label: v, description: n }, i, {
                    className: 'mc-choice-input',
                  })}
                  <span id={id(i, 'label')}>{v}</span>
                  {n !== undefined && (
                    <span
                      id={id(i, 'description')}
                      className="mc-data-table-count mc-numeric"
                    >
                      {formatCount(n)}
                    </span>
                  )}
                </label>
              )
            })}
          </div>
          {listed.length < options.length && (
            <Button variant="text" size="compact" onClick={() => setAll(true)}>
              Show all {formatCount(options.length)}
            </Button>
          )}
        </>
      )}
    </ChoiceGroup>
  )
}

/** The toolbar's Filters button, badged with the columns filtering, and the
 *  one panel it opens: a fieldset per column that filters, then Clear all. */
export function Filters<R>({ t }: { t: TableState<R> }) {
  const filtered = t.listed.filter((c) => c.facet || c.textFilter)
  if (!filtered.length) return null
  const n = t.filtering
  return (
    <Popover
      trigger={
        <>
          Filters
          {n > 0 && (
            <>
              <span className="mc-data-table-badge mc-numeric" aria-hidden>
                {formatCount(n)}
              </span>
              <span className="mc-visually-hidden"> ({formatCount(n)} on)</span>
            </>
          )}
        </>
      }
      className="mc-data-table-filters"
    >
      {filtered.map((c) =>
        c.facet ? (
          <Facet key={c.key} c={c} t={t} />
        ) : (
          <fieldset key={c.key} className="mc-data-table-facet">
            <legend className="mc-label">{c.header}</legend>
            <SearchInput
              label="Contains"
              value={t.texts[c.key] ?? ''}
              onChange={(text) => t.textTo(c.key, text)}
            />
          </fieldset>
        ),
      )}
      <Button
        variant="secondary"
        aria-disabled={n === 0 || undefined}
        onClick={() => n > 0 && t.clearAll(false)}
      >
        Clear all
      </Button>
    </Popover>
  )
}

/** While anything narrows the rows, a Chip for each, which clears it, then
 *  Clear all. */
export function Active<R>({
  t,
  onCleared,
}: {
  t: TableState<R>
  onCleared: () => void
}) {
  if (!t.narrowing.length) return null
  return (
    <div
      className="mc-data-table-active"
      role="group"
      aria-label="Filtering by"
    >
      {t.narrowing.map((n) => (
        <Chip
          key={n.key}
          family="grey"
          onRemove={() => {
            n.clear()
            // The last chip takes the row with it: focus goes to the search.
            if (t.narrowing.length === 1) onCleared()
          }}
        >
          {n.label}
        </Chip>
      ))}
      <Button
        variant="text"
        size="compact"
        onClick={() => {
          t.clearAll(true)
          onCleared()
        }}
      >
        Clear all
      </Button>
    </div>
  )
}
