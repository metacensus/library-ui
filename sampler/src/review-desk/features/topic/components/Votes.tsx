import {
  Button,
  Chip,
  ChoiceCards,
  ConfirmDialog,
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
    ask: 'Vote for the motion?',
    said: 'You voted for',
    description: 'The evidence supports the motion.',
    tone: 'positive',
    chip: 'blue',
  },
  {
    value: 'against',
    label: 'Against',
    ask: 'Vote against the motion?',
    said: 'You voted against',
    description: 'The evidence does not support the motion.',
    tone: 'problem',
    chip: 'red',
  },
  {
    value: 'abstain',
    label: 'Abstain',
    ask: 'Abstain from voting on the motion?',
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
  const [asking, setAsking] = useState<Choice | null>(null)
  if (!data) return null
  const { motion, stage, mine, tally, voters } = data
  const open = stage === 'voting'
  const counted = tally.for + tally.against + tally.abstain

  const record = (choice: Choice) =>
    cast.mutate(
      { topic, by: data.me, at: new Date().toISOString(), choice },
      {
        onSuccess: () =>
          toast.show({
            title: 'Vote recorded',
            body: `${choiceOf(choice).said}: ${motion}`,
            tone: 'done',
          }),
      },
    )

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
        value={
          asking ?? (cast.isPending ? cast.variables.choice : mine) ?? null
        }
        disabled={!open}
        onCommit={setAsking}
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
      <ConfirmDialog
        open={asking !== null}
        title={asking ? choiceOf(asking).ask : ''}
        confirmLabel="Cast vote"
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          record(asking!)
          setAsking(null)
        }}
      >
        “{motion}” You can change your vote while the topic is in voting.
      </ConfirmDialog>

      <h2>Tally</h2>
      {counted === 0 ? (
        <EmptyState>No votes have been cast yet.</EmptyState>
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
