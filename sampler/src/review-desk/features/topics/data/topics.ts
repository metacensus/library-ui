import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import type { Db, Topic } from '../../../server/model'
import { nextStep, protocolFields, stageOf } from '../../../server/rules'

const rowOf = (db: Db, topic: Topic) => {
  const papers = db.papers.filter((p) => p.topic === topic.id)
  const fields = protocolFields(db, topic.id)
  return {
    id: topic.id,
    title: topic.title,
    stage: stageOf(topic),
    next: nextStep(db, topic, db.me).label,
    /** The protocol's values read, at least once, across the papers. */
    read: papers
      .flatMap((paper) => fields.map((field) => ({ paper, field })))
      .filter(({ paper, field }) =>
        db.extractions.some((x) => x.paper === paper.id && x.field === field),
      ).length,
    values: papers.length * fields.length,
    lead: db.people.find((p) => p.id === topic.lead)!.name,
    papers: papers.length,
    updated: topic.stages.at(-1)!.at,
  }
}

/** A topic as the list shows it. */
export type TopicRow = ReturnType<typeof rowOf>

export const topicsQuery = queryOptions({
  queryKey: key('topics'),
  queryFn: () => read((db) => db.topics.map((topic) => rowOf(db, topic))),
})
