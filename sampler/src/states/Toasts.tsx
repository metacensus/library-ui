import { Button, ToastProvider, useToast } from '@metacensus/library-ui'

const TONES = [
  {
    tone: 'info',
    title: 'Export started',
    body: 'Your file is being written.',
  },
  { tone: 'done', title: 'Export ready', body: 'responses.csv is written.' },
  {
    tone: 'failed',
    title: 'Export failed',
    body: 'The server did not answer. The export page says what to try.',
  },
] as const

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
        onClick={() =>
          toast.show({
            title: 'Survey archived',
            body: 'It left the list.',
            tone: 'done',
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
            () => toast.show({ id, title: 'Export ready', tone: 'done' }),
            2000,
          )
        }}
      >
        Show, then replace
      </Button>
    </div>
  )
}

/** Buttons raising a toast of each tone, one with an action, and one that a
 *  second `show` with its id replaces in place. */
export default function Toasts() {
  return (
    <ToastProvider>
      <Raise />
    </ToastProvider>
  )
}
