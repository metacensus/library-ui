import {
  Button,
  Chip,
  Choice as ChoiceControl,
  EmptyState,
  Meter,
  Notice,
  Odometer,
  StatusLine,
  Swap,
} from '@metacensus/library-ui'
import { useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import Screen from '../../../Screen'
import type { Choice, Stage } from '../../../server/model'
import { vote } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'
import { votesQuery } from '../data/votes'
import './Topic.css'

const route = getRouteApi('/topics/$topic')

const CHOICES = [
  {
    value: 'for',
    label: 'For',
    said: 'You voted for',
    description: 'The evidence supports the motion.',
    tone: 'positive',
    chip: 'purple',
  },
  {
    value: 'against',
    label: 'Against',
    said: 'You voted against',
    description: 'The evidence does not support the motion.',
    tone: 'problem',
    chip: 'red',
  },
  {
    value: 'abstain',
    label: 'Abstain',
    said: 'You abstained',
    description: 'You cannot say, and your vote should not count either way.',
    tone: 'neutral',
    chip: 'grey',
  },
] as const

const choiceOf = (choice: Choice) => CHOICES.find((c) => c.value === choice)!

/** Why voting is closed: when it opens, or how it ended. */
function closedWords(stage: Stage, tally: Record<Choice, number>) {
  if (stage === 'scoping' || stage === 'extracting')
    return 'Voting opens once the papers are read and the lead opens it.'
  const outcome = tally.for > tally.against ? 'carried' : 'did not carry'
  return `Voting is over: the motion ${outcome}, ${tally.for} for, ${tally.against} against, ${tally.abstain} abstaining.`
}

/** The motion, the person's vote on it, how many of those who may vote have,
 *  and the tally with each voter. */
export default function Votes() {
  const { topic } = route.useParams()
  const { data } = useSuspenseQuery(votesQuery(topic))
  const cast = useWrite(vote)
  // The card chosen, held from the click until the vote settles, so it stays
  // checked while it is recorded. A write settles once the votes are read
  // back, so `mine` then holds it; a failure leaves `mine` as it was.
  const [chosen, setChosen] = useState<{ topic: string; choice: Choice }>()
  if (!data) return null
  const { motion, stage, mine, tally, voters, eligible } = data
  const open = stage === 'voting'
  const counted = tally.for + tally.against + tally.abstain

  const record = (choice: Choice) => {
    setChosen({ topic, choice })
    cast.mutate(
      { topic, by: data.me, at: new Date().toISOString(), choice },
      { onSettled: () => setChosen(undefined) },
    )
  }
  const status = cast.isPending
    ? 'Recording your vote…'
    : cast.isError
      ? `Your vote was not recorded: ${cast.error.message}`
      : mine
        ? `${choiceOf(mine).said}.`
        : 'You have not voted.'

  return (
    <Screen id="votes">
      <h2>{motion}</h2>
      {!open && <Notice tone="info">{closedWords(stage, tally)}</Notice>}
      <ChoiceControl
        look="cards"
        label="Your vote"
        options={CHOICES}
        value={(chosen?.topic === topic ? chosen.choice : mine) ?? null}
        disabled={!open}
        onCommit={record}
      />
      <StatusLine
        state={
          cast.isPending
            ? 'busy'
            : cast.isError
              ? 'failed'
              : cast.isSuccess
                ? 'done'
                : 'idle'
        }
        fix={
          <Button
            variant="secondary"
            onClick={() => record(cast.variables!.choice)}
          >
            Try again
          </Button>
        }
      >
        {status}
      </StatusLine>
      <p className="review-desk-goal">
        <Odometer value={voters.length} /> of <Odometer value={eligible} /> on
        this topic have voted
      </p>

      <h2>Tally</h2>
      {counted === 0 ? (
        <EmptyState title="No votes yet">
          {open && 'Choose For, Against or Abstain above to cast the first.'}
        </EmptyState>
      ) : (
        CHOICES.map(({ value, label, tone }) => (
          <Meter
            key={value}
            label={label}
            value={tally[value]}
            max={counted}
            valueText={`${tally[value]} of ${counted} ${counted === 1 ? 'vote' : 'votes'}`}
            tone={tone}
          />
        ))
      )}
      {voters.length > 0 && (
        <ul className="review-desk-plain review-desk-voters">
          {voters.map(({ id, name, choice }) => (
            <li key={id}>
              {name}
              <Swap value={choice}>
                <Chip family={choiceOf(choice).chip}>
                  {choiceOf(choice).label.toLowerCase()}
                </Chip>
              </Swap>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  )
}
