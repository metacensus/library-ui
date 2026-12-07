import {
  DescriptionList,
  MatchBadge,
  resolutionOf,
  SourceRef,
  type Evidence,
  type Resolution,
} from '@metacensus/library-ui'
import {
  FIELDS,
  type Disagreement,
  type Extraction,
  type Person,
} from '../../../server/model'

const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium' })

const hasPlace = (evidence: Evidence, read: Extraction) =>
  evidence.links.some((l) => l.subject === read.id)

/** How a read lands in the paper: where the pane's reader found its place if
 *  it has shown it, else where the place says, else nowhere. */
function landing(
  evidence: Evidence,
  read: Extraction,
  landed: Record<string, Resolution>,
) {
  const link = evidence.links.find((l) => l.subject === read.id)
  const place = evidence.places.find((p) => p.id === link?.place)
  return place ? (landed[place.id] ?? resolutionOf(place)) : 'missing'
}

/** Every value read from the paper, by field, each opening its place in the
 *  paper beside it; and what each settled disagreement kept. */
export default function Values({
  reads,
  settled,
  evidence,
  landed,
  people,
}: {
  reads: Extraction[]
  settled: Disagreement[]
  evidence: Evidence
  /** What the paper's reader found, by place. */
  landed: Record<string, Resolution>
  people: Person[]
}) {
  const name = (id: Person['id']) => people.find((p) => p.id === id)!.name
  return (
    <div className="paper-section" role="group" aria-labelledby="paper-values">
      <h2 id="paper-values">Values read</h2>
      {!reads.length && <p>No value has been read from this paper yet.</p>}
      {Object.entries(FIELDS).map(([field, label]) => {
        const here = reads.filter((x) => x.field === field)
        if (!here.length) return null
        const kept = settled.filter((d) => d.field === field).at(-1)?.resolved
        return (
          <div
            key={field}
            role="group"
            aria-labelledby={`paper-values-${field}`}
          >
            <h3 id={`paper-values-${field}`}>{label}</h3>
            <ul>
              {here.map((read) => (
                <li key={read.id} className="paper-read">
                  <SourceRef evidence={evidence} subject={read.id}>
                    {read.value}
                  </SourceRef>
                  <MatchBadge
                    resolution={landing(evidence, read, landed)}
                    page={read.page}
                    missingLabel={
                      hasPlace(evidence, read) ? undefined : 'No place given'
                    }
                  />
                  <span className="paper-by">
                    read by {name(read.by)}, {date.format(new Date(read.at))}
                  </span>
                </li>
              ))}
            </ul>
            {kept && (
              <DescriptionList
                items={[
                  {
                    label: 'Settled on',
                    value: `${kept.value}, by ${name(kept.by)}, ${date.format(new Date(kept.at))}`,
                  },
                ]}
              />
            )}
          </div>
        )
      })}
    </div>
  )
}
