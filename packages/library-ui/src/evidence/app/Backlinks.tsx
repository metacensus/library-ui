import { useId } from 'react'
import { Chip } from '../../containers/app/Chip.js'
import type { Evidence } from '../model.js'
import { SourceRef, type SourceRefWords } from './SourceRef.js'
import { formatCount } from '../../ground/count.js'

type BacklinksProps = SourceRefWords & {
  evidence: Evidence
  /** The id of the Place whose other citers it lists. */
  place: string
  /** The subject already open, left out. */
  except?: string
  /** Names the list, before its count: 'Also cited by' reads
   *  'Also cited by (3)'. */
  label: string
  onOpen?: (subject: string) => void
}

/** The subjects that link to a place, but one, each a SourceRef under its
 *  words, "label: text" or the sentence, followed by a grey Chip per
 *  relation. It
 *  renders nothing when no other subject cites the place. */
export function Backlinks({
  evidence,
  place,
  except,
  label,
  onOpen,
  ...words
}: BacklinksProps) {
  const labelled = useId()
  const relations = new Map<string, Set<string>>()
  for (const link of evidence.links)
    if (link.place === place && link.subject !== except)
      relations.set(
        link.subject,
        (relations.get(link.subject) ?? new Set()).add(link.relation ?? ''),
      )
  const rows = [...relations].flatMap(([id, said]) => {
    const subject = evidence.subjects.find((s) => s.id === id)
    return subject ? [{ subject, said: [...said].filter(Boolean) }] : []
  })
  if (!rows.length) return null
  return (
    <div className="mc-backlinks">
      <p id={labelled} className="mc-backlinks-label">
        {label} ({formatCount(rows.length)})
      </p>
      <ul role="list" aria-labelledby={labelled} className="mc-backlinks-list">
        {rows.map(({ subject, said }) => (
          <li key={subject.id}>
            <SourceRef
              evidence={evidence}
              subject={subject.id}
              onOpen={onOpen}
              {...words}
            >
              {subject.label
                ? `${subject.label}: ${subject.text}`
                : subject.text}
            </SourceRef>
            {said.map((relation) => (
              <Chip key={relation} family="grey">
                {relation}
              </Chip>
            ))}
          </li>
        ))}
      </ul>
    </div>
  )
}
