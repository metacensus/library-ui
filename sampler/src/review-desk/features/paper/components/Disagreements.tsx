import {
  Compare,
  ErrorState,
  fly,
  Notice,
  type CompareField,
} from '@metacensus/library-ui'
import { Link } from '@tanstack/react-router'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  FIELDS,
  type Disagreement,
  type Extraction,
  type Person,
  type Stage,
  type Stamp,
  type Topic,
} from '../../../server/model'
import { useAnnounce } from '../../../announce'
import { nameOf } from '../../../server/people'
import { resolveDisagreement } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'

type Side = 'a' | 'b'

/** The read kept for a disagreement, and who kept it; `side` is only for the
 *  Compare to show while it saves. */
type Kept = Stamp & { id: Disagreement['id']; value: string; side: Side }

/** A disagreement settled here, its line standing where its pair was. */
type Settled = Pick<Kept, 'id' | 'value'> & { field: Disagreement['field'] }

/** The open disagreements, each field's two reads side by side; keeping one
 *  settles it in place, the kept value flying to the line that says so.
 *  What the topic's publishing waits on is said above them. */
export default function Disagreements({
  topic,
  open,
  reads,
  people,
  me,
  held,
  stage,
}: {
  topic: Topic['id']
  open: Disagreement[]
  reads: Extraction[]
  people: Person[]
  me: Person['id']
  /** Unresolved disagreements across the whole topic. */
  held: number
  stage: Stage
}) {
  const resolve = useWrite((db, { id, value, by, at }: Kept) =>
    resolveDisagreement(db, id, { value, by, at }),
  )
  const announce = useAnnounce()
  const [settled, setSettled] = useState<Settled[]>([])
  // Where the kept value stood in the Compare, which its settled line flies
  // from once it shows.
  const box = useRef<HTMLElement>(null)
  const from = useRef<DOMRectReadOnly>(null)
  const landing = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (resolve.isPending)
      from.current =
        box.current
          ?.querySelector('[data-compare-kept]')
          ?.getBoundingClientRect() ?? null
  }, [resolve.isPending])
  useLayoutEffect(() => {
    const el = landing.current
    const rect = from.current
    if (!el || !rect) return
    from.current = null
    void fly(el, rect, { lift: true })
  }, [settled])

  const pair = (d: Disagreement) =>
    d.extractions.map((id) => reads.find((x) => x.id === id)!) as [
      Extraction,
      Extraction,
    ]
  const fields: CompareField[] = open.map((d) => {
    const [a, b] = pair(d)
    return {
      id: d.id,
      label: FIELDS[d.field],
      kind: 'value',
      values: [a.value, b.value],
      render: (value) => (
        <>
          {value}{' '}
          <span className="paper-by">
            read by {nameOf(people, value === a.value ? a.by : b.by)}
          </span>
        </>
      ),
    }
  })
  const picked = resolve.isPending
    ? { [resolve.variables.id]: resolve.variables.side }
    : {}
  // The last one the topic held is settled here: nothing holds it now.
  const freed = held === 0 && settled.length > 0

  return (
    <section
      ref={box}
      className="paper-section"
      aria-labelledby="paper-disagreements"
    >
      <h2 id="paper-disagreements">Disagreements</h2>
      {stage !== 'published' &&
        (freed ? (
          <Notice tone="positive">
            Nothing holds this topic’s publishing now.{' '}
            <Link to="/topics/$topic" params={{ topic }}>
              See the topic’s next step
            </Link>
          </Notice>
        ) : (
          held > 0 && (
            <Notice tone="info">
              {`Publishing is held by ${held} unresolved ${held === 1 ? 'disagreement' : 'disagreements'} in this topic, ${open.length} on this paper.`}
            </Notice>
          )
        ))}
      {resolve.isError && (
        <ErrorState onRetry={() => resolve.mutate(resolve.variables)}>
          The choice was not saved: {resolve.error.message}
        </ErrorState>
      )}
      {settled.length > 0 && (
        <ul className="paper-settled">
          {settled.map((s, i) => (
            <li key={s.id}>
              {FIELDS[s.field]}: settled on{' '}
              <strong
                ref={i === settled.length - 1 ? landing : undefined}
                className="paper-settled-value"
              >
                {s.value}
              </strong>
              , by you
            </li>
          ))}
        </ul>
      )}
      {open.length > 0 && (
        <Compare
          level={3}
          versions={[
            { name: 'First read', pick: 'Keep the first' },
            { name: 'Second read', pick: 'Keep the second' },
          ]}
          fields={fields}
          value={picked}
          onChange={(next) => {
            if (resolve.isPending) return
            const [id, side] =
              Object.entries(next).find(([key, s]) => picked[key] !== s) ?? []
            const d = open.find((o) => o.id === id)
            if (!d || !side) return
            const [a, b] = pair(d)
            const value = (side === 'a' ? a : b).value
            resolve.mutate(
              { id: d.id, side, value, by: me, at: new Date().toISOString() },
              {
                onSuccess: () => {
                  setSettled((was) => [
                    ...was,
                    { id: d.id, field: d.field, value },
                  ])
                  void announce('disagreements', {
                    title: 'Disagreement settled',
                    body: `${FIELDS[d.field]}: ${value}`,
                    tone: 'positive',
                  })
                },
              },
            )
          }}
        />
      )}
    </section>
  )
}
