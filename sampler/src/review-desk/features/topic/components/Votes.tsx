import {
  Button,
  Chip,
  ChoiceCards,
  EmptyState,
  Meter,
  Notice,
  StatusLine,
  useToast,
} from '@metacensus/library-ui'
import { useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import Screen from '../../../Screen'
import { STAGES, type Choice } from '../../../server/model'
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

export default function Votes() {
  const { topic } = route.useParams()
  const { data } = useSuspenseQuery(votesQuery(topic))
  const cast = useWrite(vote)
  const toast = useToast()
  // The card chosen, held from the click until the vote is read back, so it
  // stays checked while it is recorded; a failure lets it go.
  const [chosen, setChosen] = useState<{ topic: string; choice: Choice }>()
  if (!data) return null
  const { motion, stage, mine, tally, voters } = data
  const open = stage === 'voting'
  const counted = tally.for + tally.against + tally.abstain

  const record = (choice: Choice) => {
    setChosen({ topic, choice })
    cast.mutate(
      { topic, by: data.me, at: new Date().toISOString(), choice },
      {
        onSuccess: () =>
          toast.show({
            title: 'Vote recorded',
            body: `${choiceOf(choice).said}: ${motion}`,
            tone: 'done',
          }),
        onError: () => setChosen(undefined),
      },
    )
  }

  return (
    <Screen id="votes">
      <h2>Your vote</h2>
      {!open && (
        <Notice tone="info">
          Voting is open while a topic is in voting; this one is{' '}
          {STAGES[stage].label.toLowerCase()}.
        </Notice>
      )}
      <ChoiceCards
        label={`The motion: ${motion}`}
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
        {cast.isPending
          ? 'Recording your vote…'
          : cast.isError
            ? `Your vote was not recorded: ${cast.error.message}`
            : mine
              ? `${choiceOf(mine).said}.`
              : 'You have not voted.'}
      </StatusLine>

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
              <Chip family={choiceOf(choice).chip}>
                {choiceOf(choice).label.toLowerCase()}
              </Chip>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  )
}
