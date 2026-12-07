import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import type { Db, Person, Topic } from '../../../server/model'
import { stageOf } from '../../../server/rules'

/** The topics a person led, or extracted values in. */
const workOf = (db: Db, person: Person) =>
  db.topics
    .filter(
      (topic) =>
        topic.lead === person.id ||
        db.extractions.some(
          (x) =>
            x.by === person.id &&
            db.papers.find((p) => p.id === x.paper)!.topic === topic.id,
        ),
    )
    .map((topic: Topic) => ({
      id: topic.id,
      title: topic.title,
      stage: stageOf(topic),
      led: topic.lead === person.id,
    }))

/** A contributor as the people page shows them. */
export type Contributor = Person & { work: ReturnType<typeof workOf> }

export const contributorsQuery = queryOptions({
  queryKey: key('contributors'),
  queryFn: () =>
    read((db): Contributor[] =>
      db.people.map((person) => ({ ...person, work: workOf(db, person) })),
    ),
})
