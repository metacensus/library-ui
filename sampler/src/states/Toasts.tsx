import { Button, ToastProvider, useToast } from '@metacensus/library-ui'

const TONES = [
  {
    tone: 'info',
    title: 'Export started',
    body: 'Your file is being written.',
  },
  {
    tone: 'positive',
    title: 'Export ready',
    body: 'responses.csv is written.',
  },
  {
    tone: 'problem',
    title: 'Draft not synced',
    body: 'It is saved here, and syncs once you are back online.',
  },
] as const

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function Raise() {
  const toast = useToast()
  return (
    <div className="row">
      {TONES.map((input) => (
        <Button
          key={input.tone}
          variant="secondary"
          onClick={() => toast.show(input)}
        >
          Show {input.tone}
        </Button>
      ))}
      <Button
        variant="secondary"
        onClick={() => TONES.forEach((input) => toast.show(input))}
      >
        Show three at once
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          toast.show({
            title: 'Survey archived',
            body: 'It left the list.',
            tone: 'positive',
            action: { label: 'Undo', onAction: () => {} },
          })
        }
      >
        Show with an action
      </Button>
      <Button
        variant="secondary"
        onClick={() => {
          const id = toast.show({ id: 'export', title: 'Export started' })
          setTimeout(
            () => toast.show({ id, title: 'Export ready', tone: 'positive' }),
            2000,
          )
        }}
      >
        Show, then replace
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          void toast
            .promise(wait(2000), {
              busy: 'Exporting responses',
              done: {
                title: 'Export ready',
                body: 'responses.csv is written.',
              },
              failed: 'The export failed',
            })
            // eslint-disable-next-line no-restricted-syntax -- the toast shows the failure
            .catch(() => {})
        }
      >
        Show a step under way
      </Button>
    </div>
  )
}

/** Buttons raising a toast of each tone, three at once, one with an action,
 *  one that a second `show` with its id replaces in place, and a step whose
 *  busy toast ends in its outcome. */
export default function Toasts() {
  return (
    <ToastProvider>
      <Raise />
    </ToastProvider>
  )
}
