import type { Evidence, Link, Place, Subject } from '@metacensus/library-ui'
import type { paperFile } from '../../../server'
import { FIELDS, type Extraction, type Person } from '../../../server/model'
import { nameOf } from '../../../server/people'

type PaperFile = NonNullable<Awaited<ReturnType<typeof paperFile>>>

/** Where a read says its value is: its anchor, else its page, else nowhere.
 *  Reads at one place share it, so the place knows what else cites it. */
function placeOf(read: Extraction, { source, anchors }: PaperFile) {
  const anchor = read.anchor === undefined ? undefined : anchors[read.anchor]
  if (anchor) return { id: read.anchor!, source: source.sha256, anchor }
  if (read.page !== undefined)
    return { id: `page-${read.page}`, source: source.sha256, page: read.page }
}

/** A paper's reads as the evidence the review layout reads: each value a
 *  subject, linked to its place in the paper's file. */
export function evidenceOf(
  reads: Extraction[],
  file: PaperFile,
  people: Person[],
): Evidence {
  const places = new Map<string, Place>()
  const subjects: Subject[] = []
  const links: Link[] = []
  for (const read of reads) {
    const reader = nameOf(people, read.by).split(' ')[0]
    subjects.push({
      id: read.id,
      text: read.value,
      label: `${FIELDS[read.field]} (${reader})`,
    })
    const place = placeOf(read, file)
    if (!place) continue
    places.set(place.id, place)
    links.push({ subject: read.id, place: place.id })
  }
  return {
    sources: [file.source],
    places: [...places.values()],
    subjects,
    links,
  }
}
