import {
  Checklist,
  Chip,
  DescriptionList,
  ErrorState,
  type Evidence,
  Notice,
  SourceRef,
  Stepper,
} from '@metacensus/library-ui'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useHref } from '../../../href'
import Screen from '../../../Screen'
import { FIELDS, STAGES } from '../../../server/model'
import { sourcesQuery, subjectOf } from '../data/sources'
import { summaryQuery } from '../data/summary'
import './Topic.css'

const route = getRouteApi('/topics/$topic')

// SourceRef shows a value plainly until its places arrive.
const NONE: Evidence = { sources: [], places: [], subjects: [], links: [] }

const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium' })
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

export default function Summary() {
  const params = route.useParams()
  const href = useHref()
  const { data } = useSuspenseQuery(summaryQuery(params.topic))
  const sources = useQuery(sourcesQuery(params.topic))
  if (!data) return null
  const { stage, step, threads, disagreements } = data
  const paperHref = (paper: string) =>
    href({ to: '/topics/$topic/papers/$paper', params: { ...params, paper } })
  // A thread opened after sign-off waits on no sign-off.
  const unsigned = stage === 'signed-off' ? [] : threads
  const held =
    stage !== 'published' && (unsigned.length > 0 || disagreements.length > 0)

  return (
    <Screen id="summary">
      <Stepper
        label="Stage"
        steps={Object.values(STAGES).map((s) => s.label)}
        current={stage === 'published' ? Object.keys(STAGES).length : step}
      />
      {held && (
        <Notice title="What holds this topic">
          {unsigned.length > 0 && (
            <>
              <p>Sign-off waits on {plural(unsigned.length, 'open thread')}:</p>
              <ul>
                {unsigned.map((t) => (
                  <li key={t.id}>
                    <a
                      href={href({
                        to: '/topics/$topic/history',
                        params,
                        search: { thread: t.id },
                      })}
                    >
                      {t.about}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
          {disagreements.length > 0 && (
            <>
              <p>
                Publishing waits on{' '}
                {plural(disagreements.length, 'unresolved disagreement')}:
              </p>
              <ul>
                {disagreements.map((d) => (
                  <li key={d.id}>
                    <a href={paperHref(d.paper)}>{d.name}</a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Notice>
      )}
      <h2>State</h2>
      <DescriptionList
        items={[
          { label: 'Question', value: data.topic.question },
          { label: 'Motion', value: data.topic.motion },
          { label: 'Lead', value: data.lead },
          {
            label: 'In this stage since',
            value: date.format(new Date(data.since)),
          },
          { label: 'Papers', value: data.papers.length },
          ...(['participants', 'odds-ratio'] as const).map((field) => ({
            label: FIELDS[field],
            value: data.papers.some((p) => p.readings[field]) && (
              <ul className="review-desk-plain">
                {data.papers.map(({ paper, readings }) => {
                  const reading = readings[field]
                  return (
                    <li key={paper.id}>
                      {paper.cite}:{' '}
                      {!reading ? (
                        'not extracted'
                      ) : reading.value === null ? (
                        <Chip family="red">In dispute</Chip>
                      ) : (
                        <SourceRef
                          evidence={sources.data ?? NONE}
                          subject={subjectOf(paper.id, field)}
                          href={paperHref(paper.id)}
                        >
                          {reading.value}
                        </SourceRef>
                      )}
                    </li>
                  )
                })}
              </ul>
            ),
          })),
        ]}
      />
      {sources.isError && (
        <ErrorState onRetry={() => sources.refetch()}>
          The papers’ places did not load: values show without them.
        </ErrorState>
      )}
      <h2>To sign off</h2>
      <Checklist
        items={[
          { label: 'The topic has reached voting', done: data.reachedVoting },
          { label: 'Every thread is resolved', done: unsigned.length === 0 },
          {
            label: 'Every disagreement is settled, which publishing needs',
            done: disagreements.length === 0,
          },
        ]}
      />
    </Screen>
  )
}
