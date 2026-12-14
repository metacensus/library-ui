import { queryOptions } from '@tanstack/react-query'
import type { Evidence, Place, Source } from '@metacensus/library-ui'
import { citedAnchor, key, paperFile, read } from '../../../server'
import {
  FIELDS,
  type Field,
  type Paper,
  type Topic,
} from '../../../server/model'
import { readingsOf } from './readings'

/** The fields Summary cites. */
export const CITED = ['participants', 'odds-ratio'] as const

/** The id SourceRef finds a paper's value by. */
export const subjectOf = (paper: Paper['id'], field: Field) =>
  `${paper}.${field}`

/** Where each agreed value Summary cites says so: a place for each
 *  that has an anchor or a page, in a paper that has a file. */
export const sourcesQuery = (topic: Topic['id']) =>
  queryOptions({
    queryKey: key('topics', topic, 'sources'),
    queryFn: async (): Promise<Evidence> => {
      const rows = (await read((db) => readingsOf(db, topic))) ?? []
      const files = await Promise.all(rows.map((r) => paperFile(r.paper)))
      const evidence: Evidence = {
        sources: files.flatMap((f): Source[] => (f ? [f.source] : [])),
        places: [],
        subjects: [],
        links: [],
      }
      rows.forEach(({ paper, readings }, i) => {
        const file = files[i]
        if (!file) return
        for (const field of CITED) {
          const reading = readings[field]
          if (!reading || reading.value === null) continue
          const { value, extraction: x } = reading
          const anchor = citedAnchor(x, file)?.anchor
          if (!anchor && x.page === undefined) continue
          const place: Place = {
            id: x.id,
            source: file.source.sha256,
            ...(anchor ? { anchor } : { page: x.page }),
          }
          const subject = subjectOf(paper.id, field)
          evidence.places.push(place)
          evidence.subjects.push({
            id: subject,
            text: value,
            label: FIELDS[field],
          })
          evidence.links.push({ subject, place: place.id })
        }
      })
      return evidence
    },
  })
