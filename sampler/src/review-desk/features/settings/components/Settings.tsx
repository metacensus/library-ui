import {
  Button,
  Card,
  DisplayChoices,
  PageHeader,
  StatusLine,
  ToggleGroup,
} from '@metacensus/library-ui'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import Screen from '../../../Screen'
import type { Notify } from '../../../server/model'
import { setNotify } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'
import { notifyQuery } from '../data/notify'

const OPTIONS: { value: Notify; label: string }[] = [
  { value: 'votes', label: 'Votes' },
  { value: 'threads', label: 'Threads' },
  { value: 'disagreements', label: 'Disagreements' },
  { value: 'stages', label: 'Stage changes' },
]

export default function Settings() {
  const { data: saved = [] } = useQuery(notifyQuery)
  // What is pressed, once it differs from what is saved.
  const [edited, setEdited] = useState<Notify[] | null>(null)
  const write = useWrite(setNotify)
  const pressed = edited ?? saved

  return (
    <Screen id="settings">
      <PageHeader
        title="Settings"
        description="How the desk looks, and what it tells you about."
      />
      <Card title="Display" level={2}>
        <DisplayChoices />
      </Card>
      <Card
        title="Notifications"
        level={2}
        actions={
          <>
            <Button
              disabled={write.isPending || edited === null}
              onClick={() =>
                write.mutate(pressed, { onSuccess: () => setEdited(null) })
              }
            >
              Save
            </Button>
            <StatusLine
              state={
                write.isPending
                  ? 'busy'
                  : write.isError
                    ? 'failed'
                    : write.isSuccess
                      ? 'done'
                      : 'idle'
              }
            >
              {write.isPending
                ? 'Saving'
                : write.isError
                  ? write.error.message
                  : write.isSuccess
                    ? 'Saved'
                    : ''}
            </StatusLine>
          </>
        }
      >
        <ToggleGroup
          label="Tell me about"
          options={OPTIONS}
          value={pressed}
          onChange={(to) => {
            write.reset()
            setEdited(to)
          }}
        />
      </Card>
    </Screen>
  )
}
