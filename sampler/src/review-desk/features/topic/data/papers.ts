import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import type { Paper, Topic } from '../../../server/model'
import {
  fieldsRead,
  openDisagreements,
  protocolFields,
  stageOf,
} from '../../../server/rules'

/** One of a topic's papers as the Papers tab lists it. */
export type PaperRow = Pick<Paper, 'id' | 'cite' | 'title' | 'year'> & {
  /** The current protocol's fields read from it, by anyone. */
  read: number
  /** Those read by the person signed in. */
  yours: number
  /** How many fields the protocol reads. */
  fields: number
  /** Its open disagreements. */
  disagreements: number
  pdf: boolean
}

/** A topic's papers with how far each is read, by anyone and by the person,
 *  and what waits on it; undefined for no such topic. */
export const papersQuery = (topic: Topic['id']) =>
  queryOptions({
    queryKey: key('topics', topic, 'papers'),
    queryFn: () =>
      read((db) => {
        const found = db.topics.find((t) => t.id === topic)
        if (!found) return undefined
        const fields = protocolFields(db, topic).length
        const open = openDisagreements(db, topic)
        return {
          extracting: stageOf(found) === 'extracting',
          papers: db.papers
            .filter((p) => p.topic === topic)
            .map(({ id, cite, title, year, file }): PaperRow => ({
              id,
              cite,
              title,
              year,
              read: fieldsRead(db, id).length,
              yours: fieldsRead(db, id, db.me).length,
              fields,
              disagreements: open.filter((d) => d.paper === id).length,
              pdf: file !== undefined,
            })),
        }
      }),
  })
