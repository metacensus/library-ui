import {
  Attribution,
  DescriptionList,
  MatchBadge,
  type AttributionStep,
} from '@metacensus/library-ui'
import type { ReviewLanding } from '@metacensus/library-ui/pdf'
import {
  FIELDS,
  type Disagreement,
  type Extraction,
  type Person,
} from '../../../server/model'
import { nameOf } from '../../../server/people'

/** The value open in the paper beside it: who read it and when, where the
 *  paper's reader found it, and the read it disagrees with, or what settled
 *  that. */
export default function Value({
  open,
  reads,
  disagreements,
  people,
}: {
  open: ReviewLanding | undefined
  reads: Extraction[]
  disagreements: Disagreement[]
  people: Person[]
}) {
  const read = reads.find((x) => x.id === open?.subject)
  if (!open || !read)
    return <p>Open a value to see who read it, and where the paper says it.</p>
  const disagreement = disagreements.find((d) =>
    d.extractions.includes(read.id),
  )
  const other = reads.find(
    (x) => x.id !== read.id && disagreement?.extractions.includes(x.id),
  )
  const steps: AttributionStep[] = [
    {
      kind: 'made',
      actor: { kind: 'person', name: nameOf(people, read.by) },
      at: read.at,
      verb: 'Read',
      value: read.value,
    },
  ]
  const kept = disagreement?.resolved
  if (kept)
    steps.push({
      kind: 'checked',
      actor: { kind: 'person', name: nameOf(people, kept.by) },
      at: kept.at,
      verb: 'Settled',
      value: kept.value,
    })
  return (
    <section
      className="paper-section paper-value"
      aria-labelledby="paper-value"
    >
      <h2 id="paper-value">
        {FIELDS[read.field]}: {read.value}
      </h2>
      <Attribution label="Who read this value" steps={steps} />
      <DescriptionList
        items={[
          {
            label: 'In the paper',
            value: <MatchBadge resolution={open.resolution} page={read.page} />,
          },
          ...(other
            ? [
                {
                  label: kept ? 'Differed from' : 'Differs from',
                  value: `${other.value}, read by ${nameOf(people, other.by)}`,
                },
              ]
            : []),
        ]}
      />
    </section>
  )
}
