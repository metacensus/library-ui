import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import type { Db, Topic } from '../../../server/model'
import { stageOf } from '../../../server/rules'

const rowOf = (db: Db, topic: Topic) => ({
  id: topic.id,
  title: topic.title,
  stage: stageOf(topic),
  lead: db.people.find((p) => p.id === topic.lead)!.name,
  papers: db.papers.filter((p) => p.topic === topic.id).length,
  updated: topic.stages.at(-1)!.at,
})

/** A topic as the list shows it. */
export type TopicRow = ReturnType<typeof rowOf>

export const topicsQuery = queryOptions({
  queryKey: key('topics'),
  queryFn: () => read((db) => db.topics.map((topic) => rowOf(db, topic))),
})
