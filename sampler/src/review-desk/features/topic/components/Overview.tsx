import {
  Button,
  Checklist,
  Chip,
  ConfirmDialog,
  DataTable,
  DescriptionList,
  ErrorState,
  Notice,
  SourceRef,
  Stepper,
  Swap,
  Timeline,
  useToast,
  type DataTableColumn,
  type Evidence,
  type LinkProps,
  type TimelineEvent,
} from '@metacensus/library-ui'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import {
  getRouteApi,
  Link,
  linkOptions,
  useLinkProps,
} from '@tanstack/react-router'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { link, useRouted } from '../../../link'
import Screen from '../../../Screen'
import {
  FIELDS,
  STAGES,
  type Disagreement,
  type Stage,
  type Thread,
  type Topic,
} from '../../../server/model'
import { advance, Held, type Step } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'
import { overviewQuery, type Hold } from '../data/overview'
import type { PaperReadings } from '../data/readings'
import { sourcesQuery, subjectOf } from '../data/sources'
import './Topic.css'

const route = getRouteApi('/topics/$topic')

// SourceRef shows a value plainly until its places arrive.
const NONE: Evidence = { sources: [], places: [], subjects: [], links: [] }

type Move = { topic: Topic['id']; stage: Stage; by: string; at: string }

/** The lead's move at each stage one moves on from: its words, when it is
 *  taken, what its confirm asks and its toast says, and how another says
 *  the lead takes it. Signed off, the move is the report's. */
const MOVES: Partial<
  Record<
    Stage,
    { label: string; when: string; ask: string; said: string; does: string }
  >
> = {
  scoping: {
    label: 'Start extracting',
    when: 'once the protocol says what to read from each paper',
    ask: 'Start extracting?',
    said: 'The topic is extracting',
    does: 'starts extracting',
  },
  extracting: {
    label: 'Open voting',
    when: 'once the papers are read',
    ask: 'Open voting?',
    said: 'The topic is in voting',
    does: 'opens voting',
  },
  voting: {
    label: 'Sign off',
    when: 'once every thread is resolved',
    ask: 'Sign off the topic?',
    said: 'The topic is signed off',
    does: 'signs off',
  },
  'signed-off': {
    label: 'Review and publish the report',
    when: 'once every disagreement is settled',
    ask: 'Publish the report?',
    said: 'The topic is published',
    does: 'publishes the report',
  },
}

const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium' })

/** "the thread is resolved", "2 disagreements are settled". */
function settledWords(holds: Hold[]) {
  const kind = holds[0]!.kind
  const done = kind === 'thread' ? 'resolved' : 'settled'
  return holds.length === 1
    ? `the ${kind} is ${done}`
    : `${holds.length} ${kind}s are ${done}`
}

/** Where a hold is settled: its thread, or the paper of its disagreement. */
const holdPlace = (
  topic: string,
  hold: { kind: Hold['kind']; id: string; paper?: string },
) =>
  hold.kind === 'thread'
    ? linkOptions({
        to: '/topics/$topic/discussion',
        params: { topic },
        search: { thread: hold.id },
      })
    : linkOptions({
        to: '/topics/$topic/papers/$paper',
        params: { topic, paper: hold.paper! },
      })

/** Where a step of the person's own is taken: the paper, thread or vote it
 *  names. */
const stepPlace = (
  routed: ReturnType<typeof useRouted>,
  topic: string,
  step: Step,
) => {
  const at = step.at
  if (at && 'paper' in at)
    return routed({
      to: '/topics/$topic/papers/$paper',
      params: { topic, paper: at.paper },
    })
  if (at && 'thread' in at)
    return routed({
      to: '/topics/$topic/discussion',
      params: { topic },
      search: { thread: at.thread },
    })
  return routed({ to: '/topics/$topic/votes', params: { topic } })
}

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

/** The region's one button where it is a link: the person's own step, or
 *  the report a signed-off topic is published from. */
function LinkStep({
  href,
  linkProps,
  children,
}: {
  href: string
  linkProps: LinkProps
  children: ReactNode
}) {
  return (
    <Button {...linkProps} href={href}>
      {children}
    </Button>
  )
}

export default function Overview() {
  const params = route.useParams()
  const { data } = useSuspenseQuery(overviewQuery(params.topic))
  const sources = useQuery(sourcesQuery(params.topic))
  const move = useWrite((db, { topic, stage, ...stamp }: Move) =>
    advance(db, topic, stamp, stage),
  )
  const toast = useToast()
  const routed = useRouted()
  // The stage whose move the dialog asks about, so its words stay that
  // move's as the topic moves on under it.
  const [asking, setAsking] = useState(false)
  const [asked, setAsked] = useState<Stage | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // Set once a move is taken: as the dialog closes, focus goes where the
  // result shows, and otherwise back to the step that opened it.
  const moved = useRef(false)
  const actionBox = useRef<HTMLDivElement>(null)
  const wasAsking = useRef(false)
  // Once the dialog has gone, and the page under it is no longer inert.
  useEffect(() => {
    if (asking || !wasAsking.current) {
      wasAsking.current = asking
      return
    }
    wasAsking.current = false
    if (moved.current) heading.current?.focus()
    else actionBox.current?.querySelector('button')?.focus()
    moved.current = false
  }, [asking])
  const holdsBox = useRef<HTMLDivElement>(null)
  const holdsId = useId()
  // A soft-disabled button ignores its own press, which still reaches its
  // box: there it takes the person to the first thing that holds the step.
  const heldNow = (data?.holds.length ?? 0) > 0
  useEffect(() => {
    const box = actionBox.current
    if (!box || !heldNow) return
    const go = () =>
      holdsBox.current?.querySelector<HTMLAnchorElement>('a[href]')?.focus()
    box.addEventListener('click', go)
    return () => box.removeEventListener('click', go)
  }, [heldNow])
  const discussion = link(
    useLinkProps({ to: '/topics/$topic/discussion', params }),
  )
  if (!data) return null
  const { stage, next, holds, lead, topic } = data
  const leads = lead.id === data.me
  const moveOf = MOVES[stage]
  const held = holds.length > 0
  // A refusal belongs to the stage it was refused at.
  const refused =
    move.error instanceof Held && move.variables?.stage === stage
      ? move.error
      : undefined

  const ask = asked && MOVES[asked]
  const take = async () => {
    if (!asked || !ask) return
    try {
      await move.mutateAsync({
        topic: params.topic,
        stage: asked,
        by: data.me,
        at: new Date().toISOString(),
      })
    } catch (error) {
      if (!(error instanceof Held)) throw error
      setAsking(false)
      return
    }
    toast.show({ title: ask.label, body: ask.said, tone: 'positive' })
    moved.current = true
  }

  const sentence = !moveOf
    ? 'Nothing is left to do: the report is published.'
    : leads
      ? held
        ? `${moveOf.label} ${moveOf.when}.`
        : `${moveOf.label}: nothing holds it.`
      : next.mine
        ? `${next.label}: the topic is ${next.held.toLowerCase()}.`
        : `${lead.name} ${moveOf.does} ${held ? `once ${settledWords(holds)}` : 'next'}.`

  const action = !moveOf ? null : leads ? (
    stage === 'signed-off' ? (
      <LinkStep {...routed({ to: '/topics/$topic/report', params })}>
        {moveOf.label}
      </LinkStep>
    ) : (
      <Button
        softDisabled={held}
        aria-describedby={held ? holdsId : undefined}
        onClick={() => {
          setAsked(stage)
          setAsking(true)
        }}
      >
        <Swap value={moveOf.label}>{moveOf.label}</Swap>
      </Button>
    )
  ) : next.mine ? (
    <LinkStep {...stepPlace(routed, params.topic, next)}>{next.label}</LinkStep>
  ) : null

  const columns: DataTableColumn<PaperReadings>[] = [
    {
      key: 'paper',
      header: 'Paper',
      value: ({ paper }) => paper.cite,
      render: ({ paper }) => (
        <Link
          to="/topics/$topic/papers/$paper"
          params={{ ...params, paper: paper.id }}
        >
          {paper.cite}
        </Link>
      ),
    },
    ...data.fields.map((field): DataTableColumn<PaperReadings> => ({
      key: field,
      header: FIELDS[field],
      numeric: true,
      value: ({ readings }) => readings[field]?.value ?? '',
      render: ({ paper, readings }) => {
        const reading = readings[field]
        if (!reading) return '—'
        if (reading.value === null) return <Chip family="red">In dispute</Chip>
        return (
          <PaperSource
            evidence={sources.data ?? NONE}
            subject={subjectOf(paper.id, field)}
            topic={params.topic}
            paper={paper.id}
          >
            {reading.value}
          </PaperSource>
        )
      },
    })),
  ]

  const events = data.happened.map(
    ({ id, at, who, act, thread, detail }): TimelineEvent => ({
      id,
      at,
      actor: { kind: 'person', name: who },
      act: thread ? (
        <>
          {act}{' '}
          <Link
            to="/topics/$topic/discussion"
            params={params}
            search={{ thread: thread.id }}
          >
            {thread.about}
          </Link>
        </>
      ) : (
        act
      ),
      detail,
    }),
  )

  return (
    <Screen id="overview">
      <Stepper
        label="Stage"
        steps={Object.values(STAGES).map((s) => s.label)}
        current={stage === 'published' ? Object.keys(STAGES).length : data.step}
        stepCaption={(step, n, count) => (
          <>
            Step {n} of {count} · {step}
          </>
        )}
      />
      <section className="overview-next" aria-labelledby="overview-next">
        <h2 id="overview-next" ref={heading} tabIndex={-1}>
          Next step
        </h2>
        <p>{sentence}</p>
        {held && (
          <div ref={holdsBox}>
            <Checklist
              id={holdsId}
              label={
                stage === 'voting'
                  ? 'What sign-off waits on'
                  : 'What publishing waits on'
              }
              items={[
                {
                  label:
                    stage === 'voting'
                      ? 'The vote is open'
                      : 'The topic is signed off',
                  done: true,
                },
                ...holds.map((hold) => ({
                  label:
                    hold.kind === 'thread'
                      ? `Resolve “${hold.about}”`
                      : `Settle ${hold.name}`,
                  done: false,
                  ...routed(holdPlace(params.topic, hold)),
                  detail:
                    hold.kind === 'thread'
                      ? `An open thread, ${hold.comments} comments`
                      : 'Two reads differ',
                })),
              ]}
            />
          </div>
        )}
        {refused && (
          <Notice tone="caution" title={`${moveOf?.label} was refused`}>
            <p>{refused.message}</p>
            <ul className="review-desk-holds">
              {refused.by.map((by) => (
                <li key={by.id}>
                  <RefusedBy topic={params.topic} by={by} />
                </li>
              ))}
            </ul>
          </Notice>
        )}
        {action && <div ref={actionBox}>{action}</div>}
        {asking && ask && (
          // Mounted for each ask, so a closed one holds no state.
          <ConfirmDialog
            open
            title={ask.ask}
            confirmLabel={ask.label}
            pendingLabel={`${ask.label}…`}
            doneLabel={ask.said}
            onClose={() => {
              setAsking(false)
            }}
            onConfirm={take}
          >
            “{topic.title}” moves on in your name, and it cannot be moved back.
          </ConfirmDialog>
        )}
      </section>
      <section aria-labelledby="overview-state">
        <h2 id="overview-state">Where it stands</h2>
        <DescriptionList
          items={[
            { label: 'Question', value: topic.question },
            { label: 'Motion', value: topic.motion },
            { label: 'Lead', value: lead.name },
            {
              label: 'In this stage since',
              value: date.format(new Date(data.since)),
            },
            { label: 'Papers', value: data.papers.length },
          ]}
        />
        <DataTable
          className="review-desk-values"
          label="Values by paper"
          filterLabel="Filter papers"
          density="compact"
          rows={data.papers}
          columns={columns}
          rowKey={({ paper }) => paper.id}
        />
        {sources.isError && (
          <ErrorState onRetry={() => sources.refetch()}>
            The papers’ places did not load: values show without them.
          </ErrorState>
        )}
      </section>
      <section aria-labelledby="overview-activity">
        <h2 id="overview-activity">Recent activity</h2>
        <Timeline
          label="Recent activity"
          events={events}
          order="newest"
          collapseAfter={5}
        />
        <Button variant="text" {...discussion.linkProps} href={discussion.href}>
          See the whole discussion
        </Button>
      </section>
    </Screen>
  )
}

/** What a refusal names, linked to where it is settled. */
function RefusedBy({
  topic,
  by,
}: {
  topic: string
  by: Thread | Disagreement
}) {
  const thread = 'about' in by
  const place = useRouted()(
    holdPlace(topic, {
      kind: thread ? 'thread' : 'disagreement',
      id: by.id,
      ...(!thread && { paper: by.paper }),
    }),
  )
  return (
    <a {...place.linkProps} href={place.href}>
      {thread ? by.about : `${FIELDS[by.field]}`}
    </a>
  )
}
