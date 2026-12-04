// Sketch 2: Notice, StatusLine and Toast, each saying what only it should.
import {
  Button,
  Checkbox,
  Field,
  Label,
  Notice,
  RadioGroup,
  SegmentedControl,
  Textarea,
} from '@metacensus/library-ui'
import { useRef, useState } from 'react'
import { StatusLine, ToastProvider, useToast, type StatusTone } from './parts'

type Outcome = 'ok' | 'retry' | 'refused'
type FailureAs = 'line' | 'toast'

type Save =
  | { phase: 'clean' }
  | { phase: 'dirty' }
  | { phase: 'saving' }
  | { phase: 'saved'; at: Date }
  | { phase: 'failed'; outcome: 'retry' | 'refused' }

const time = (d: Date) =>
  d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export default function FeedbackSketch() {
  return (
    <ToastProvider>
      <Sketch />
    </ToastProvider>
  )
}

function Sketch() {
  const toast = useToast()
  const [outcome, setOutcome] = useState<Outcome>('ok')
  const [failureAs, setFailureAs] = useState<FailureAs>('line')
  const [changed, setChanged] = useState(true)
  const [archived, setArchived] = useState(false)
  const [answer, setAnswer] = useState<'yes' | 'partly' | 'no' | null>(null)
  const [note, setNote] = useState('')
  const [save, setSave] = useState<Save>({ phase: 'clean' })
  const exporting = useRef(false)

  const edit = () => setSave({ phase: 'dirty' })
  const runSave = () => {
    setSave({ phase: 'saving' })
    setTimeout(() => {
      if (outcome === 'ok') {
        setSave({ phase: 'saved', at: new Date() })
        if (failureAs === 'toast') toast({ title: 'Saved', tone: 'done' })
        return
      }
      if (failureAs === 'toast') {
        // The pattern to compare against: the failure is said once, then gone.
        setSave({ phase: 'clean' })
        toast({ title: 'Save failed', tone: 'failed' })
        return
      }
      setSave({ phase: 'failed', outcome })
    }, 1200)
  }

  const line: { tone: StatusTone; words: string } = (() => {
    switch (save.phase) {
      case 'clean':
        return { tone: 'quiet', words: 'No changes yet' }
      case 'dirty':
        return { tone: 'quiet', words: 'Unsent changes' }
      case 'saving':
        return { tone: 'busy', words: 'Saving…' }
      case 'saved':
        return { tone: 'done', words: `Saved, confirmed ${time(save.at)}` }
      case 'failed':
        return {
          tone: 'failed',
          words:
            save.outcome === 'retry'
              ? 'Not saved: the connection dropped. Your answer is still here.'
              : 'Not saved: B. Sample saved this task at 10:41. Your answer is still here.',
        }
    }
  })()

  const startExport = () => {
    if (exporting.current) return
    exporting.current = true
    toast({ title: 'Export started', body: 'We’ll tell you when it’s ready.' })
    setTimeout(() => {
      exporting.current = false
      toast({
        title: 'Export ready',
        body: 'answers-task-4.csv, 12 rows',
        tone: 'done',
        action: { label: 'Download', onAction: () => {} },
      })
    }, 4000)
  }
  const archive = () => {
    setArchived(true)
    toast({
      title: 'Task 4 archived',
      action: { label: 'Undo', onAction: () => setArchived(false) },
    })
  }

  return (
    <div className="fb">
      <Rules />
      <div className="fb-split">
        <section className="fb-app" aria-label="The pretend app">
          <header className="fb-app-head">
            <div>
              <p className="note">Task 4 of 12</p>
              <h2>Severe toxicity by genotype</h2>
            </div>
            <div className="row">
              <Button variant="secondary" onClick={startExport}>
                Export answers
              </Button>
              <Button variant="secondary" disabled={archived} onClick={archive}>
                Archive task
              </Button>
            </div>
          </header>
          {archived && (
            <Notice title="This task is archived">
              <p>Its answer can’t change. Restore it to keep working.</p>
              <Button variant="secondary" onClick={() => setArchived(false)}>
                Restore
              </Button>
            </Notice>
          )}
          {changed && (
            <Notice tone="info" title="The paper changed since the last review">
              <p>
                Two of its quotes were found again only approximately. Check
                them before you answer.
              </p>
            </Notice>
          )}
          <fieldset className="fb-form" disabled={archived}>
            <RadioGroup
              label="Does the paper report severe toxicity by genotype?"
              name="answer"
              value={answer}
              onChange={(v) => {
                setAnswer(v)
                edit()
              }}
              options={[
                { value: 'yes', label: 'Yes' },
                { value: 'partly', label: 'Partly' },
                { value: 'no', label: 'No' },
              ]}
            />
            <Field>
              <Label>Note</Label>
              <Textarea
                rows={3}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value)
                  edit()
                }}
              />
            </Field>
            <div className="fb-save">
              <Button
                disabled={save.phase === 'saving' || save.phase === 'clean'}
                onClick={runSave}
              >
                Save
              </Button>
              {failureAs === 'line' ? (
                <StatusLine
                  tone={line.tone}
                  action={
                    save.phase === 'failed' &&
                    (save.outcome === 'retry' ? (
                      <Button variant="secondary" onClick={runSave}>
                        Try again
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        onClick={() => setSave({ phase: 'dirty' })}
                      >
                        Show their answer beside mine
                      </Button>
                    ))
                  }
                >
                  {line.words}
                </StatusLine>
              ) : (
                <span className="note">(no status line in this mode)</span>
              )}
            </div>
          </fieldset>
        </section>
        <aside className="fb-sim" aria-label="Simulate">
          <h2>Simulate</h2>
          <SegmentedControl
            label="The next save will"
            value={outcome}
            onChange={setOutcome}
            options={[
              { value: 'ok', label: 'Succeed' },
              { value: 'retry', label: 'Drop' },
              { value: 'refused', label: 'Be refused' },
            ]}
          />
          <SegmentedControl
            label="Say a save’s result with"
            value={failureAs}
            onChange={(v) => {
              setFailureAs(v)
              setSave((s) => (s.phase === 'failed' ? { phase: 'dirty' } : s))
            }}
            options={[
              { value: 'line', label: 'StatusLine (proposed)' },
              { value: 'toast', label: 'Toast only' },
            ]}
          />
          <Checkbox
            label="The paper changed since the last review"
            checked={changed}
            onChange={(e) => setChanged(e.target.checked)}
          />
          <Button
            variant="secondary"
            onClick={() =>
              toast({
                title: 'B. Sample finished task 7',
                body: 'Its answer differs from yours on task 3.',
                action: { label: 'Compare', onAction: () => {} },
              })
            }
          >
            Another reviewer finishes a task
          </Button>
          <details>
            <summary>What to judge</summary>
            <ul>
              <li>
                Make the next save drop, then save. Now do it with “Toast only”
                while looking at the right side of the screen. Which one would
                you miss?
              </li>
              <li>
                Is “Saved, confirmed 10:42” calm enough to sit there all day?
              </li>
              <li>
                Archive the task: the toast says it happened (with Undo), the
                Notice says it is still true. Is that split clear?
              </li>
              <li>
                Toasts last 6 seconds, 10 with a button, and pause while hovered
                or focused. Right? Should one with a button stay until closed?
              </li>
              <li>Do we need a list of earlier toasts somewhere?</li>
            </ul>
          </details>
        </aside>
      </div>
    </div>
  )
}

function Rules() {
  return (
    <table className="fb-rules">
      <caption>Which one says it?</caption>
      <thead>
        <tr>
          <th scope="col"></th>
          <th scope="col">It says</th>
          <th scope="col">It lives</th>
          <th scope="col">It lasts</th>
          <th scope="col">Screen readers</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">Notice</th>
          <td>A fact about this page you should know before acting</td>
          <td>At the top of what it is about</td>
          <td>While the fact is true</td>
          <td>Read in place, not announced</td>
        </tr>
        <tr>
          <th scope="row">StatusLine</th>
          <td>The state of one thing you are working on</td>
          <td>Beside that thing’s control</td>
          <td>Until the state changes</td>
          <td>Changes announced politely; a failure is an alert</td>
        </tr>
        <tr>
          <th scope="row">Toast</th>
          <td>An event, often from elsewhere or after a wait</td>
          <td>One corner, for the whole app</td>
          <td>Seconds; never the only record of a failure</td>
          <td>Announced politely, never takes focus</td>
        </tr>
      </tbody>
    </table>
  )
}
