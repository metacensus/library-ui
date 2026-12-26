import { queryOptions } from '@tanstack/react-query'
import { key, read } from '../../../server'
import { FIELDS, STAGES, type Topic } from '../../../server/model'
import {
  nextStep,
  openDisagreements,
  openThreads,
  protocolFields,
  stageOf,
} from '../../../server/rules'
import { happenedOn } from '../../discussion/data/discussion'
import { readingsOf } from './readings'

/** One thing the topic's next move waits on: an open thread, or an
 *  unsettled disagreement, with where it is settled. */
export type Hold =
  | { kind: 'thread'; id: string; about: string; comments: number }
  | { kind: 'disagreement'; id: string; paper: string; name: string }

/** A topic's Overview: where it stands, what moves it on and who takes that
 *  step, its values paper by paper, and what happened on it lately. */
export const overviewQuery = (id: Topic['id']) =>
  queryOptions({
    queryKey: key('topics', id, 'overview'),
    queryFn: () =>
      read((db) => {
        const topic = db.topics.find((t) => t.id === id)
        if (!topic) return undefined
        const stage = stageOf(topic)
        const cite = (paper: string) =>
          db.papers.find((p) => p.id === paper)!.cite
        // Sign-off waits on the threads, publishing on the disagreements.
        const holds: Hold[] =
          stage === 'voting'
            ? openThreads(db, id).map((t) => ({
                kind: 'thread',
                id: t.id,
                about: t.about,
                comments: t.comments.length,
              }))
            : stage === 'signed-off'
              ? openDisagreements(db, id).map((d) => ({
                  kind: 'disagreement',
                  id: d.id,
                  paper: d.paper,
                  name: `${FIELDS[d.field]} in ${cite(d.paper)}`,
                }))
              : []
        return {
          topic,
          me: db.me,
          stage,
          step: Object.keys(STAGES).indexOf(stage),
          since: topic.stages.at(-1)!.at,
          lead: db.people.find((p) => p.id === topic.lead)!,
          next: nextStep(db, topic, db.me),
          holds,
          fields: protocolFields(db, id),
          papers: readingsOf(db, id)!,
          happened: happenedOn(db, id),
        }
      }),
  })
