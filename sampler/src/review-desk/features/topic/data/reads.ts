import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import { FIELDS, type Db, type Field, type Topic } from '../../../server/model'
import { nameOf } from '../../../server/people'

/** A paper, one of its fields, or one reader's value of that field. */
export type ReadNode = {
  key: string
  label: string
  /** The paper's id, which a reader's value links to. */
  paper: string
  /** A paper's fields, or a read field's values; none for a value, or for a
   *  field no one has read. */
  children?: ReadNode[]
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** What each of the topic's papers has read, field by field, and each
 *  reader's value; undefined for no such topic. */
export function readsOf(db: Db, topic: Topic['id']): ReadNode[] | undefined {
  if (!db.topics.some((t) => t.id === topic)) return undefined
  const fields = Object.keys(FIELDS) as Field[]
  return db.papers
    .filter((paper) => paper.topic === topic)
    .map((paper) => {
      const children = fields.map((field): ReadNode => {
        const reads = db.extractions.filter(
          (x) => x.paper === paper.id && x.field === field,
        )
        const at = `${paper.id}/${field}`
        return reads.length
          ? {
              key: at,
              label: FIELDS[field],
              paper: paper.id,
              children: reads.map((x) => ({
                key: x.id,
                label: `${x.value}, read by ${nameOf(db.people, x.by)}`,
                paper: paper.id,
              })),
            }
          : { key: at, label: `${FIELDS[field]}: not read`, paper: paper.id }
      })
      const unread = children.filter((field) => !field.children).length
      return {
        key: paper.id,
        label: `${paper.cite}: ${unread ? `${plural(unread, 'field')} not read` : 'every field read'}`,
        paper: paper.id,
        children,
      }
    })
}

export const readsQuery = (topic: Topic['id']) =>
  queryOptions({
    queryKey: key('topics', topic, 'reads'),
    queryFn: () => read((db) => readsOf(db, topic)),
  })
