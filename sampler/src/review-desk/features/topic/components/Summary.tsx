import {
  Button,
  Checklist,
  ConfirmDialog,
  Chip,
  DescriptionList,
  ErrorState,
  type Evidence,
  Notice,
  SourceRef,
  StatusLine,
  Stepper,
  useToast,
} from '@metacensus/library-ui'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi, Link, useLinkProps } from '@tanstack/react-router'
import { useRef, useState, type ReactNode } from 'react'
import { link } from '../../../link'
import Screen from '../../../Screen'
import { FIELDS, STAGES, type Stage, type Topic } from '../../../server/model'
import { advance, Held, publish, signOff } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'
import { CITED, sourcesQuery, subjectOf } from '../data/sources'
import { summaryQuery } from '../data/summary'
import './Topic.css'

const route = getRouteApi('/topics/$topic')

// SourceRef shows a value plainly until its places arrive.
const NONE: Evidence = { sources: [], places: [], subjects: [], links: [] }

type Move = {
  rule: typeof advance
  topic: Topic['id']
  stage: Stage
  stamp: { by: string; at: string }
}

const STEPS: Partial<
  Record<
    Stage,
    { label: string; ask: string; said: string; rule: typeof advance }
  >
> = {
  scoping: {
    label: 'Start extracting',
    ask: 'Start extracting?',
    said: 'The topic is extracting',
    rule: advance,
  },
  extracting: {
    label: 'Open voting',
    ask: 'Open voting?',
    said: 'The topic is in voting',
    rule: advance,
  },
  voting: {
    label: 'Sign off',
    ask: 'Sign off the topic?',
    said: 'The topic is signed off',
    rule: signOff,
  },
  'signed-off': {
    label: 'Publish',
    ask: 'Publish the topic?',
    said: 'The topic is published',
    rule: publish,
  },
}

const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium' })
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** A value's source, linked to its paper through the router. */
function PaperSource({
  evidence,
  subject,
  topic,
  paper,
  children,
}: {
  evidence: Evidence
  subject: string
  topic: string
  paper: string
  children: ReactNode
}) {
  const { href, linkProps } = link(
    useLinkProps({
      to: '/topics/$topic/papers/$paper',
      params: { topic, paper },
    }),
  )
  return (
    <SourceRef
      evidence={evidence}
      subject={subject}
      href={href}
      linkProps={linkProps}
    >
      {children}
    </SourceRef>
  )
}

export default function Summary() {
  const params = route.useParams()
  const { data } = useSuspenseQuery(summaryQuery(params.topic))
  const sources = useQuery(sourcesQuery(params.topic))
  const move = useWrite((db, { rule, topic, stage, stamp }: Move) =>
    rule(db, topic, stamp, stage),
  )
  const toast = useToast()
  const [asking, setAsking] = useState(false)
  const state = useRef<HTMLHeadingElement>(null)
  if (!data) return null
  const { stage, step, threads, disagreements } = data
  // A thread opened after sign-off waits on no sign-off.
  const unsigned = stage === 'signed-off' ? [] : threads
  const next = STEPS[stage]
  const take = () =>
    move.mutate(
      {
        rule: next!.rule,
        topic: params.topic,
        stage,
        stamp: { by: data.me, at: new Date().toISOString() },
      },
      {
        onSuccess: () => {
          toast.show({ title: next!.label, body: next!.said, tone: 'positive' })
          // The step's button was disabled while it saved, so the dialog's
          // focus return found nothing: focus goes to where the result shows.
          state.current?.focus()
        },
      },
    )
  // An error or a pending write belongs to the step that made it.
  const here =
    move.variables?.topic === params.topic && move.variables.stage === stage
  const failed = move.isError && here
  const refused = failed && move.error instanceof Held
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
        <Notice tone="caution" title="What holds this topic">
          {unsigned.length > 0 && (
            <>
              <p>Sign-off waits on {plural(unsigned.length, 'open thread')}:</p>
              <ul className="review-desk-holds">
                {unsigned.map((t) => (
                  <li key={t.id}>
                    <Link
                      to="/topics/$topic/history"
                      params={params}
                      search={{ thread: t.id }}
                    >
                      {t.about}
                    </Link>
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
              <ul className="review-desk-holds">
                {disagreements.map((d) => (
                  <li key={d.id}>
                    <Link
                      to="/topics/$topic/papers/$paper"
                      params={{ ...params, paper: d.paper }}
                    >
                      {d.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Notice>
      )}
      {next && (
        <>
          <h2>Next step</h2>
          <Button
            disabled={move.isPending}
            onClick={() => {
              move.reset()
              setAsking(true)
            }}
          >
            {next.label}
          </Button>
          <StatusLine
            state={move.isPending ? 'busy' : failed ? 'failed' : 'idle'}
            fix={
              refused ? undefined : (
                <Button
                  variant="secondary"
                  size="compact"
                  onClick={() => setAsking(true)}
                >
                  Try again
                </Button>
              )
            }
          >
            {move.isPending
              ? `${next.label}…`
              : failed
                ? `${next.label} ${refused ? 'was refused' : 'could not be saved'}: ${move.error.message}`
                : ''}
          </StatusLine>
          <ConfirmDialog
            open={asking}
            title={next.ask}
            confirmLabel={next.label}
            onClose={() => setAsking(false)}
            onConfirm={() => {
              take()
              setAsking(false)
            }}
          >
            “{data.topic.title}” moves on in your name, and it cannot be moved
            back.
          </ConfirmDialog>
        </>
      )}
      <h2 ref={state} tabIndex={-1}>
        State
      </h2>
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
          ...CITED.map((field) => ({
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
                        <PaperSource
                          evidence={sources.data ?? NONE}
                          subject={subjectOf(paper.id, field)}
                          topic={params.topic}
                          paper={paper.id}
                        >
                          {reading.value}
                        </PaperSource>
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
