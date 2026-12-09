import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import type { Db, Extraction, Field, Paper, Topic } from '../../../server/model'
import { keptRead } from '../../../server/rules'

/** What a topic's papers say of one field once the extractors agree. */
export type Reading = {
  /** Null while a disagreement over the field is open. */
  value: string | null
  /** The read the value comes from, which says where in the paper. */
  extraction: Extraction
}

export type PaperReadings = {
  paper: Paper
  readings: Partial<Record<Field, Reading>>
}

function readingOf(db: Db, paper: Paper, field: Field): Reading | undefined {
  const same = (x: { paper: string; field: Field }) =>
    x.paper === paper.id && x.field === field
  const latest = db.extractions.filter(same).at(-1)
  if (!latest) return undefined
  const disagreements = db.disagreements.filter(same)
  if (disagreements.some((d) => !d.resolved)) {
    return { value: null, extraction: latest }
  }
  const settled = disagreements.at(-1)
  if (!settled?.resolved) return { value: latest.value, extraction: latest }
  return { value: settled.resolved.value, extraction: keptRead(db, settled) }
}

/** The topic's papers with what was read from each, or undefined for no such
 *  topic. */
export function readingsOf(
  db: Db,
  topic: Topic['id'],
): PaperReadings[] | undefined {
  if (!db.topics.some((t) => t.id === topic)) return undefined
  return db.papers
    .filter((paper) => paper.topic === topic)
    .map((paper) => ({
      paper,
      readings: Object.fromEntries(
        (['participants', 'odds-ratio', 'ci-low', 'ci-high'] as const).flatMap(
          (field) => {
            const reading = readingOf(db, paper, field)
            return reading ? [[field, reading]] : []
          },
        ),
      ),
    }))
}

export const readingsQuery = (topic: Topic['id']) =>
  queryOptions({
    queryKey: key('topics', topic, 'readings'),
    queryFn: () => read((db) => readingsOf(db, topic)),
  })
