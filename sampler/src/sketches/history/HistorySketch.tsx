// Sketch 5: a record's history. Who made a value, what happened to the record,
// and what people said about it: Attribution, Timeline and CommentThread.
import { Button, Checkbox, SegmentedControl } from '@metacensus/library-ui'
import { useState } from 'react'
import { Card, StatusChip } from '../cards/parts'
import { Named, XrayContext } from '../choice/parts'
import {
  Attribution,
  CommentThread,
  Timeline,
  type Actor,
  type Event,
  type Step,
  type Thread,
  type TimeMode,
} from './parts'

const NOW = Date.now()
const ago = (minutes: number) => new Date(NOW - minutes * 60_000)
const H = 60
const D = 24 * H

const ME: Actor = { kind: 'person', name: 'A. Example' }
const QC: Actor = { kind: 'person', name: 'B. Sample' }
const EX3: Actor = { kind: 'tool', name: 'extractor v3' }
const EX4: Actor = { kind: 'tool', name: 'extractor v4' }
const LOC: Actor = { kind: 'tool', name: 'locator 1.2' }

type Value = { id: string; label: string; value: string; steps: Step[] }

const VALUES: Value[] = [
  {
    id: 'carriers',
    label: 'Carriers',
    value: '91 (7.1%)',
    steps: [
      { act: 'Extracted', actor: EX3, at: ago(3 * D) },
      { act: 'checked', actor: QC, at: ago(D + 2 * H) },
    ],
  },
  {
    id: 'carrier-tox',
    label: 'Severe toxicity, carriers',
    value: '46%',
    steps: [
      { act: 'Extracted', actor: EX3, at: ago(3 * D) },
      { act: 'edited', actor: ME, at: ago(2 * D) },
    ],
  },
  {
    id: 'or',
    label: 'Adjusted odds ratio',
    value: '2.9 (1.9 to 4.4)',
    steps: [
      { act: 'Entered', actor: ME, at: ago(2 * D) },
      { act: 'checked', actor: QC, at: ago(20 * H) },
    ],
  },
]

const QUOTE_STEPS: Step[] = [
  { act: 'Found', actor: LOC, at: ago(3 * D) },
  { act: 'accepted', actor: ME, at: ago(2 * D) },
]

const THREADS: Thread[] = [
  {
    id: 't-tox',
    about: 'Severe toxicity, carriers: 46%',
    comments: [
      {
        id: 'c1',
        author: QC,
        at: ago(22 * H),
        text: 'The extractor said 42%. Which row of Table 1 did you use?',
      },
      {
        id: 'c2',
        author: ME,
        at: ago(20 * H),
        text: 'The “All carriers” row. 42 is the count of events, not the rate.',
      },
    ],
  },
  {
    id: 't-cohort',
    about: 'Cohort size: 1,284',
    comments: [
      {
        id: 'c3',
        author: QC,
        at: ago(D + 4 * H),
        text: 'Does 1,284 include the two retrospective centres?',
      },
      { id: 'c4', author: ME, at: ago(D + 3 * H), text: 'Yes, all four.' },
    ],
    resolved: { by: QC, at: ago(D + 2 * H) },
  },
]

const EVENTS: Event[] = [
  {
    id: 'e1',
    at: ago(3 * D),
    actor: EX3,
    act: 'extracted 6 values from the paper',
  },
  { id: 'e2', at: ago(3 * D - 1), actor: LOC, act: 'found 4 quotes' },
  {
    id: 'e3',
    at: ago(2 * D),
    actor: ME,
    act: 'answered the task',
    detail: 'Yes: the paper reports severe toxicity by genotype.',
  },
  {
    id: 'e4',
    at: ago(2 * D - 1),
    actor: ME,
    act: 'changed Severe toxicity, carriers',
    detail: '42% → 46%',
  },
  { id: 'e5', at: ago(2 * D - 2), actor: ME, act: 'sent the task to QC' },
  {
    id: 'e6',
    at: ago(D + 4 * H),
    actor: QC,
    act: 'commented on Cohort size',
    thread: 't-cohort',
  },
  {
    id: 'e7',
    at: ago(D + 2 * H),
    actor: QC,
    act: 'checked Carriers and resolved the thread on Cohort size',
    thread: 't-cohort',
  },
  {
    id: 'e8',
    at: ago(22 * H),
    actor: QC,
    act: 'commented on Severe toxicity, carriers',
    thread: 't-tox',
  },
  {
    id: 'e9',
    at: ago(20 * H),
    actor: ME,
    act: 'replied about Severe toxicity, carriers',
    thread: 't-tox',
  },
  {
    id: 'e10',
    at: ago(20 * H - 1),
    actor: QC,
    act: 'checked Adjusted odds ratio',
  },
]

const QC_LINES = [
  'Thanks. Can you add the row name to the note so the next reader sees it?',
  'Looks right now. I’ll resolve this once the note says which row.',
  'One more: is the denominator 91 or 89 after exclusions?',
]

export default function HistorySketch() {
  const [xray, setXray] = useState(true)
  const [mode, setMode] = useState<TimeMode>('relative')
  const [attrAs, setAttrAs] = useState<'chain' | 'last'>('chain')
  const [order, setOrder] = useState<'oldest' | 'newest'>('oldest')
  const [values, setValues] = useState(VALUES)
  const [threads, setThreads] = useState(THREADS)
  const [events, setEvents] = useState(EVENTS)
  const [approved, setApproved] = useState<Date>()
  const [lit, setLit] = useState<string>()
  const [qcLine, setQcLine] = useState(0)
  const [, setTick] = useState(0)

  const log = (e: Omit<Event, 'id' | 'at'>) =>
    setEvents((all) => [
      ...all,
      { ...e, id: `e${all.length + 1}-${Date.now()}`, at: new Date() },
    ])
  const short = (t: Thread) => t.about.split(':')[0]!
  const reply = (id: string, author: Actor, text: string) => {
    const t = threads.find((x) => x.id === id)!
    setThreads((all) =>
      all.map((x) =>
        x.id === id
          ? {
              ...x,
              resolved: undefined,
              comments: [
                ...x.comments,
                { id: `c-${Date.now()}`, author, at: new Date(), text },
              ],
            }
          : x,
      ),
    )
    log({ actor: author, act: `replied about ${short(t)}`, thread: id })
  }
  const resolve = (id: string, by: Actor, open: boolean) => {
    const t = threads.find((x) => x.id === id)!
    setThreads((all) =>
      all.map((x) =>
        x.id === id
          ? { ...x, resolved: open ? undefined : { by, at: new Date() } }
          : x,
      ),
    )
    log({
      actor: by,
      act: `${open ? 'reopened' : 'resolved'} the thread on ${short(t)}`,
      thread: id,
    })
  }
  const showThread = (id: string) => {
    document
      .getElementById(`thread-${id}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setLit(id)
    setTimeout(() => setLit(undefined), 1600)
  }
  const rerun = () => {
    setValues((all) =>
      all.map((v) =>
        v.id === 'carriers'
          ? {
              ...v,
              steps: [
                ...v.steps,
                { act: 're-extracted', actor: EX4, at: new Date() },
              ],
            }
          : v,
      ),
    )
    log({
      actor: EX4,
      act: 're-extracted Carriers',
      detail: 'Same value: 91 (7.1%). The check before it no longer covers it.',
    })
  }
  const open = threads.filter((t) => !t.resolved)
  const shownEvents = order === 'oldest' ? events : [...events].reverse()

  return (
    <XrayContext.Provider value={xray}>
      <Rules />
      <div className="hi-sim" aria-label="Simulate" role="group">
        <Checkbox
          label="X-ray: name each element and say why it was picked"
          checked={xray}
          onChange={(e) => setXray(e.target.checked)}
        />
        <div className="hi-sim-row">
          <SegmentedControl
            label="Times"
            value={mode}
            onChange={(v) => {
              setMode(v)
              setTick((n) => n + 1)
            }}
            options={[
              { value: 'relative', label: 'Relative' },
              { value: 'absolute', label: 'Absolute' },
            ]}
          />
          <SegmentedControl
            label="Say where a value came from with"
            value={attrAs}
            onChange={setAttrAs}
            options={[
              { value: 'chain', label: 'The whole chain (proposed)' },
              { value: 'last', label: '“Last edited by” only' },
            ]}
          />
          <SegmentedControl
            label="Timeline order"
            value={order}
            onChange={setOrder}
            options={[
              { value: 'oldest', label: 'Oldest first' },
              { value: 'newest', label: 'Newest first' },
            ]}
          />
        </div>
        <div className="hi-sim-row">
          <Button
            variant="secondary"
            onClick={() => {
              reply('t-tox', QC, QC_LINES[qcLine % QC_LINES.length]!)
              setQcLine((n) => n + 1)
            }}
          >
            B. Sample replies on 46%
          </Button>
          <Button variant="secondary" onClick={rerun}>
            The extractor re-runs (v4)
          </Button>
        </div>
      </div>

      <section className="hi-app" aria-label="The pretend app">
        <header className="hi-app-head">
          <div>
            <p className="note">Task 4 of 12 · QC</p>
            <h2>Severe toxicity by genotype</h2>
          </div>
          <div className="hi-app-actions">
            <Named
              name="StatusChip (sketch 4)"
              why="the state right now; the history says how it got here"
              keys="none, it is read"
            >
              {approved ? (
                <StatusChip tone="positive">Approved</StatusChip>
              ) : (
                <StatusChip tone="progress">In QC</StatusChip>
              )}
            </Named>
            {!approved && (
              <Button
                disabled={open.length > 0}
                onClick={() => {
                  setApproved(new Date())
                  log({ actor: QC, act: 'approved the task' })
                }}
              >
                Approve as B. Sample
              </Button>
            )}
          </div>
        </header>
        {!approved && open.length > 0 && (
          <p className="note hi-blocked">
            {open.length} open {open.length === 1 ? 'thread' : 'threads'}:
            resolve {open.length === 1 ? 'it' : 'them'} before approving.
          </p>
        )}
        <div className="hi-split">
          <div className="hi-main">
            <Named
              name="Attribution"
              why="where one value came from: made, changed, checked, by whom"
              keys="none, it is read"
            >
              <Card title="Extracted values" level={3}>
                <ul className="hi-values" role="list">
                  {values.map((v) => {
                    const t = threads.find((x) =>
                      x.about.startsWith(v.label + ':'),
                    )
                    return (
                      <li key={v.id}>
                        <div className="hi-value-head">
                          <span className="hi-label">{v.label}</span>
                          <span className="hi-value">{v.value}</span>
                          {t && !t.resolved && (
                            <button
                              type="button"
                              className="hi-jump"
                              onClick={() => showThread(t.id)}
                            >
                              {t.comments.length} comments, open
                            </button>
                          )}
                        </div>
                        <Attribution
                          steps={v.steps}
                          mode={mode}
                          lastOnly={attrAs === 'last'}
                        />
                      </li>
                    )
                  })}
                </ul>
              </Card>
            </Named>
            <Card title="The quote behind it" level={3}>
              <blockquote className="hi-quote">
                “Severe (grade 3 or higher) toxicity occurred in 46% of carriers
                and 22% of non-carriers.”
              </blockquote>
              <Attribution
                steps={QUOTE_STEPS}
                mode={mode}
                lastOnly={attrAs === 'last'}
              />
            </Card>
            <Named
              name="CommentThread"
              why="a conversation about one thing, open until someone resolves it"
              keys="Tab to reply, Resolve"
            >
              <div className="hi-threads">
                <h3>Comments</h3>
                {threads.map((t) => (
                  <CommentThread
                    key={t.id}
                    thread={t}
                    mode={mode}
                    me={ME}
                    lit={lit === t.id}
                    onReply={(text) => reply(t.id, ME, text)}
                    onResolve={() => resolve(t.id, ME, false)}
                    onReopen={() => resolve(t.id, ME, true)}
                  />
                ))}
              </div>
            </Named>
          </div>
          <aside className="hi-side" aria-label="History">
            <Named
              name="Timeline"
              why="everything that happened to this task, in order; read-only"
              keys="Tab to its links"
            >
              <h3 className="hi-side-title">History</h3>
              <Timeline
                events={shownEvents}
                mode={mode}
                onShowThread={showThread}
              />
            </Named>
          </aside>
        </div>
      </section>

      <details className="hi-judge">
        <summary>What to judge</summary>
        <ul>
          <li>
            Switch to “Last edited by” only. What do you lose? Could you still
            tell that 46% started as a tool’s 42%?
          </li>
          <li>
            Re-run the extractor. Carriers now says its check is older than its
            value. Is that warning worth the noise?
          </li>
          <li>
            Tools get a cog in a square and quieter text; people get initials.
            Enough to tell them apart at a glance?
          </li>
          <li>
            The timeline only says a comment happened and links to it; the words
            stay in the thread. Would you rather read them in the timeline?
          </li>
          <li>
            Approve stays off while a thread is open. Right rule, or too strict?
          </li>
          <li>Relative times or absolute: which by default?</li>
        </ul>
      </details>
    </XrayContext.Provider>
  )
}

function Rules() {
  return (
    <table className="hi-rules">
      <caption>Which one says it?</caption>
      <thead>
        <tr>
          <th scope="col"></th>
          <th scope="col">It answers</th>
          <th scope="col">It lives</th>
          <th scope="col">Who appears</th>
          <th scope="col">It changes when</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">Attribution</th>
          <td>Where did this one value come from?</td>
          <td>Beside the value</td>
          <td>People and tools, each marked</td>
          <td>Anyone or anything touches the value</td>
        </tr>
        <tr>
          <th scope="row">Timeline</th>
          <td>What happened to this record, in order?</td>
          <td>Its own panel or tab</td>
          <td>People and tools</td>
          <td>Anything happens; it never edits</td>
        </tr>
        <tr>
          <th scope="row">CommentThread</th>
          <td>What did people say about this one thing?</td>
          <td>Under or beside that thing</td>
          <td>People only</td>
          <td>Someone replies, resolves or reopens</td>
        </tr>
        <tr>
          <th scope="row">StatusChip</th>
          <td>Where does it stand now?</td>
          <td>The record’s header</td>
          <td>No one</td>
          <td>The state changes; it keeps no history</td>
        </tr>
      </tbody>
    </table>
  )
}
