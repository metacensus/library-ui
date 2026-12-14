import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import type { Db, Person } from '../../../server/model'
import { stageOf } from '../../../server/rules'

const workOf = (db: Db, person: Person) =>
  db.topics
    .map((topic) => ({
      id: topic.id,
      title: topic.title,
      stage: stageOf(topic),
      led: topic.lead === person.id,
      extracts: db.extractions.some(
        (x) =>
          x.by === person.id &&
          db.papers.find((p) => p.id === x.paper)!.topic === topic.id,
      ),
      invited: person.topics?.includes(topic.id) ?? false,
    }))
    .filter((work) => work.led || work.extracts || work.invited)

export type Contributor = Person & { work: ReturnType<typeof workOf> }

export const contributorsQuery = queryOptions({
  queryKey: key('contributors'),
  queryFn: () =>
    read((db): Contributor[] =>
      db.people.map((person) => ({ ...person, work: workOf(db, person) })),
    ),
})
