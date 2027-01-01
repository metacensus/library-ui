import { SplitView } from '@metacensus/library-ui'

type Props = {
  startLabel: string
  /** Absent, the end is a SplitView of its own, the paper beside notes. */
  endLabel?: string
  storageKey: string
  defaultShare?: number
  narrow?: 'tabs' | 'stack'
}

const LINES = Array.from({ length: 12 }, (_, i) => `Line ${i + 1}`)

/** A SplitView whose panes hold markup: a heading and a list in the start, a
 *  heading and a form in the end, each long enough to scroll. */
export default function SplitViews({ startLabel, endLabel, ...rest }: Props) {
  if (endLabel === undefined)
    return (
      <SplitView
        {...rest}
        startLabel={startLabel}
        start={<h3 className="sampler-own">{startLabel}</h3>}
        end={
          <SplitViews
            startLabel="The paper"
            endLabel="The notes"
            storageKey={`${rest.storageKey}-end`}
          />
        }
      />
    )
  return (
    <SplitView
      {...rest}
      startLabel={startLabel}
      endLabel={endLabel}
      start={
        <>
          <h3 className="sampler-own">{startLabel}</h3>
          <ul>
            {LINES.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </>
      }
      end={
        <>
          <h3 className="sampler-own">{endLabel}</h3>
          <form onSubmit={(e) => e.preventDefault()}>
            {['Title', 'Author', 'Year', 'Notes'].map((field) => (
              <p key={field}>
                <label>
                  {field} <input name={field} className="sampler-own" />
                </label>
              </p>
            ))}
          </form>
          <ul>
            {LINES.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </>
      }
    />
  )
}
