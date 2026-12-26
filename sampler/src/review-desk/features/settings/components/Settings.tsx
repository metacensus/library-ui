import {
  Button,
  Card,
  Choice,
  counted,
  DisplayChoices,
  Notice,
  PageHeader,
  StatusLine,
} from '@metacensus/library-ui'
import { useQuery } from '@tanstack/react-query'
import { useState, useSyncExternalStore } from 'react'
import Screen from '../../../Screen'
import { setSwitches, switches, watch } from '../../../server'
import type { Notify } from '../../../server/model'
import { setNotify } from '../../../server/rules'
import type { Switches } from '../../../server/store'
import { useWrite } from '../../../server/useWrite'
import { notifyQuery } from '../data/notify'
import './Settings.css'

const OPTIONS: { value: Notify; label: string }[] = [
  { value: 'threads', label: 'Threads' },
  { value: 'disagreements', label: 'Disagreements' },
]

const LATENCIES = [
  { value: '0', label: '0' },
  { value: '300', label: '300ms' },
  { value: '2000', label: '2s' },
  { value: '10000', label: '10s' },
]

export default function Settings() {
  return (
    <Screen id="settings">
      <PageHeader
        title="Settings"
        description="How the desk looks, what it tells you about, and, for a demo, how its server answers."
      />
      <div className="settings-cards">
        <Card title="Display" level={2}>
          <DisplayChoices />
        </Card>
        <Notifications />
        <PretendServer />
      </div>
    </Screen>
  )
}

/** Saves each change as it is made; a failure puts the choice back. */
function Notifications() {
  const { data: saved = [] } = useQuery(notifyQuery)
  // What was pressed last, until a failure puts back what is saved.
  const [pressed, setPressed] = useState<Notify[] | null>(null)
  const write = useWrite(setNotify)
  const save = (to: Notify[]) => {
    setPressed(to)
    write.mutate(to, { onError: () => setPressed(null) })
  }
  const [state, words] = write.isPending
    ? (['busy', 'Saving'] as const)
    : write.isSuccess
      ? (['done', 'Saved'] as const)
      : (['idle', ''] as const)
  return (
    <Card
      title="Notifications"
      level={2}
      actionStatus={<StatusLine state={state}>{words}</StatusLine>}
    >
      <Choice
        look="pills"
        label="Tell me about"
        options={OPTIONS}
        value={pressed ?? saved}
        onChange={save}
      />
      {write.isError && (
        <Notice
          tone="problem"
          role="alert"
          title="Not saved"
          action={
            <Button
              variant="secondary"
              size="compact"
              onClick={() => save(write.variables)}
            >
              Try again
            </Button>
          }
        >
          {write.error.message} The choice is back as it was saved.
        </Notice>
      )}
    </Card>
  )
}

/** The fake server's switches, kept under `review-desk:server`, so a
 *  reviewer can see each loading, error and retry state on purpose. */
function PretendServer() {
  const now = JSON.parse(
    useSyncExternalStore(watch, () => JSON.stringify(switches())),
  ) as Switches
  return (
    <Card
      title="Pretend server"
      level={2}
      meta="Demo controls for the sampler's fake server"
      secondaryActions={
        <Button
          variant="secondary"
          onClick={() => setSwitches({ ...now, failures: now.failures + 1 })}
        >
          Fail the next request
        </Button>
      }
      actionStatus={
        <StatusLine state="idle">
          {now.failures
            ? `The next ${counted(now.failures, 'request')} will fail`
            : 'No request will fail'}
        </StatusLine>
      }
    >
      <Choice
        look="segments"
        label="Answer after"
        options={LATENCIES}
        value={String(now.latency)}
        onChange={(to) => setSwitches({ ...now, latency: Number(to) })}
      />
    </Card>
  )
}
