import {
  Button,
  Card,
  counted,
  EmptyState,
  Odometer,
  PageHeader,
  Stagger,
  StatusChip,
} from '@metacensus/library-ui'
import { useQuery } from '@tanstack/react-query'
import { linkOptions, useLinkProps } from '@tanstack/react-router'
import { link } from '../../../link'
import Screen from '../../../Screen'
import { STAGES, type Stage } from '../../../server/model'
import { workQuery, type WorkStep } from '../data/work'
import './Work.css'

/** Where a step is taken: the paper, thread, vote or report it names. */
const placeOf = (step: WorkStep) => {
  const params = { topic: step.topic }
  const at = step.at
  if (at && 'paper' in at)
    return linkOptions({
      to: '/topics/$topic/papers/$paper',
      params: { ...params, paper: at.paper },
    })
  if (at && 'thread' in at)
    return linkOptions({
      to: '/topics/$topic/discussion',
      params,
      search: { thread: at.thread },
    })
  if (step.kind === 'vote')
    return linkOptions({ to: '/topics/$topic/votes', params })
  if (step.stage === 'signed-off')
    return linkOptions({ to: '/topics/$topic/report', params })
  return linkOptions({ to: '/topics/$topic', params })
}

/** A step as a card: its topic, its stage and what holds it, and the one
 *  button that takes it, the first step's the screen's primary action. */
function StepCard({ step, first }: { step: WorkStep; first: boolean }) {
  const place = link(useLinkProps(placeOf(step)))
  const stage = STAGES[step.stage]
  return (
    <Card
      title={step.title}
      level={2}
      status={<StatusChip tone={stage.tone}>{stage.label}</StatusChip>}
      meta={step.held}
      action={
        <Button
          variant={first ? 'primary' : 'secondary'}
          {...place.linkProps}
          href={place.href}
        >
          {step.label}
        </Button>
      }
    />
  )
}

/** A stage's count, linking to the topics at it. */
function StageLink({ stage, count }: { stage: Stage; count: number }) {
  const to = link(useLinkProps({ to: '/topics', search: { stage: [stage] } }))
  return (
    <a {...to.linkProps} href={to.href} className="work-stage">
      <span>{STAGES[stage].label}</span>
      <Odometer value={count} className="work-stage-count" />
    </a>
  )
}

/** What waits on the person signed in, across every topic, holding others
 *  first; and the topics by stage. */
export default function Work() {
  const { data } = useQuery(workQuery)
  const browse = link(useLinkProps({ to: '/topics' }))
  if (!data) return null
  const { steps, stages } = data
  return (
    <Screen id="work">
      <PageHeader
        title="Your work"
        description="The steps waiting on you, those that hold others first."
      />
      <p className="work-count">
        {steps.length
          ? `${counted(steps.length, 'step')} ${steps.length === 1 ? 'waits' : 'wait'} on you.`
          : 'No step waits on you.'}
      </p>
      <nav aria-label="Topics by stage" className="work-stages">
        <h2 className="work-stages-title mc-type-caption">Topics by stage</h2>
        <ul role="list">
          {(Object.keys(STAGES) as Stage[]).map((stage) => (
            <li key={stage}>
              <StageLink stage={stage} count={stages[stage]} />
            </li>
          ))}
        </ul>
      </nav>
      {steps.length ? (
        <Stagger as="ul" on="mount" role="list" className="work-steps">
          {steps.map((step, i) => (
            <li key={`${step.topic}-${step.kind}`}>
              <StepCard step={step} first={i === 0} />
            </li>
          ))}
        </Stagger>
      ) : (
        <EmptyState
          title="Nothing needs you right now"
          action={
            <Button {...browse.linkProps} href={browse.href}>
              Browse topics
            </Button>
          }
        >
          Every topic you’re on is waiting on someone else.
        </EmptyState>
      )}
    </Screen>
  )
}
