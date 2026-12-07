import {
  DescriptionList,
  MatchBadge,
  resolutionOf,
  SourceRef,
  type Evidence,
  type Place,
  type Resolution,
} from '@metacensus/library-ui'
import type { PdfQuadSelector } from '@metacensus/library-ui/pdf/anchor'
import {
  FIELDS,
  type Disagreement,
  type Extraction,
  type Person,
} from '../../../server/model'
import { nameOf } from '../../../server/people'

const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium' })

/** The page a place is on: its own, else its anchor's first quad's. */
const pageOf = (place: Place) =>
  place.page ??
  place.anchor?.target.selector.find(
    (s): s is PdfQuadSelector => s.type === 'PdfQuadSelector',
  )?.quads[0]?.page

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
  landed: Record<string, Resolution>
  people: Person[]
}) {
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
              {here.map((read) => {
                const link = evidence.links.find((l) => l.subject === read.id)
                const place = evidence.places.find((p) => p.id === link?.place)
                return (
                  <li key={read.id} className="paper-read">
                    <SourceRef evidence={evidence} subject={read.id}>
                      {read.value}
                    </SourceRef>
                    {place ? (
                      <MatchBadge
                        resolution={landed[place.id] ?? resolutionOf(place)}
                        page={pageOf(place)}
                      />
                    ) : (
                      <MatchBadge
                        resolution="missing"
                        missingLabel="No place given"
                      />
                    )}
                    <span className="paper-by">
                      read by {nameOf(people, read.by)},{' '}
                      {date.format(new Date(read.at))}
                    </span>
                  </li>
                )
              })}
            </ul>
            {kept && (
              <DescriptionList
                items={[
                  {
                    label: 'Settled on',
                    value: `${kept.value}, by ${nameOf(people, kept.by)}, ${date.format(new Date(kept.at))}`,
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
