import {
  Compare,
  ErrorState,
  Notice,
  type CompareField,
} from '@metacensus/library-ui'
import {
  FIELDS,
  type Disagreement,
  type Extraction,
  type Person,
  type Stage,
  type Stamp,
} from '../../../server/model'
import { useAnnounce } from '../../../announce'
import { nameOf } from '../../../server/people'
import { resolveDisagreement } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'

type Side = 'a' | 'b'

/** The read kept for a disagreement, and who kept it; `side` is only for the
 *  Compare to show while it saves. */
type Kept = Stamp & { id: Disagreement['id']; value: string; side: Side }

/** The open disagreements, each field's two reads side by side; keeping one
 *  settles it. What the topic's publishing waits on is said above them. */
export default function Disagreements({
  open,
  reads,
  people,
  me,
  held,
  stage,
  settled,
}: {
  open: Disagreement[]
  reads: Extraction[]
  people: Person[]
  me: Person['id']
  /** Unresolved disagreements across the whole topic. */
  held: number
  stage: Stage
  settled: boolean
}) {
  const resolve = useWrite((db, { id, value, by, at }: Kept) =>
    resolveDisagreement(db, id, { value, by, at }),
  )
  const announce = useAnnounce()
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

  return (
    <section className="paper-section" aria-labelledby="paper-disagreements">
      <h2 id="paper-disagreements">Disagreements</h2>
      {stage !== 'published' && (
        <Notice tone={held ? 'info' : 'positive'}>
          {held
            ? `Publishing is held by ${held} unresolved ${held === 1 ? 'disagreement' : 'disagreements'} in this topic, ${open.length} on this paper.`
            : 'No disagreement holds this topic’s publishing.'}
        </Notice>
      )}
      {resolve.isError && (
        <ErrorState onRetry={() => resolve.mutate(resolve.variables)}>
          The choice was not saved: {resolve.error.message}
        </ErrorState>
      )}
      {open.length > 0 ? (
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
            resolve.mutate(
              {
                id: d.id,
                side,
                value: (side === 'a' ? a : b).value,
                by: me,
                at: new Date().toISOString(),
              },
              {
                onSuccess: () =>
                  void announce('disagreements', {
                    title: 'Disagreement settled',
                    body: `${FIELDS[d.field]}: ${(side === 'a' ? a : b).value}`,
                    tone: 'positive',
                  }),
              },
            )
          }}
        />
      ) : (
        <p>
          {settled
            ? 'Every disagreement on this paper is settled.'
            : 'No two readers differ on this paper.'}
        </p>
      )}
    </section>
  )
}
