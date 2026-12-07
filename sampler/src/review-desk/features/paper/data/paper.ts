import { queryOptions } from '@tanstack/react-query'
import { key, paperFile, read } from '../../../server'
import type { Paper, Topic } from '../../../server/model'
import { openDisagreements, stageOf } from '../../../server/rules'

/** A paper with its topic, what was read from it, where readers disagree, the
 *  disagreements that hold its topic's publishing, and its PDF; null when
 *  there is no such paper under that topic. A paper with no PDF fails: its
 *  screen has nothing to extract from. */
export const paperQuery = (topicId: Topic['id'], id: Paper['id']) =>
  queryOptions({
    queryKey: key('papers', topicId, id),
    queryFn: async () => {
      const found = await read((db) => {
        const paper = db.papers.find((p) => p.id === id)
        if (paper?.topic !== topicId) return null
        const topic = db.topics.find((t) => t.id === paper.topic)!
        return {
          paper,
          topic: { id: topic.id, title: topic.title, stage: stageOf(topic) },
          reads: db.extractions.filter((x) => x.paper === id),
          disagreements: db.disagreements.filter((d) => d.paper === id),
          held: openDisagreements(db, topic.id).length,
        }
      })
      if (!found) return null
      const file = await paperFile(found.paper)
      if (!file) throw new Error('This paper has no PDF to read.')
      return { ...found, file }
    },
  })
