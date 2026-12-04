// Sketch 3: controls that look alike, split by one question: does it change
// where you are, or what is chosen?
import {
  Button,
  Checkbox,
  EmptyState,
  Notice,
  RadioGroup,
  SegmentedControl,
} from '@metacensus/library-ui'
import { useEffect, useState } from 'react'
import { StatusLine } from '../feedback/parts'
import {
  ChoiceCards,
  ConfirmDialog,
  Named,
  Stepper,
  TabLinks,
  TabPanels,
  ToggleGroup,
  XrayContext,
} from './parts'

type Workspace = 'author' | 'qc' | 'leader'
type Filter = 'mine' | 'flagged' | 'disagree'
type Verdict = 'supports' | 'qualifies' | 'contradicts' | 'unrelated'

const WORKSPACES: { value: Workspace; label: string }[] = [
  { value: 'author', label: 'Author' },
  { value: 'qc', label: 'QC' },
  { value: 'leader', label: 'Leader' },
]

const TASKS: { n: number; title: string; tags: Filter[] }[] = [
  { n: 1, title: 'Cohort size', tags: ['mine'] },
  { n: 2, title: 'Carrier frequency', tags: ['mine', 'flagged'] },
  { n: 3, title: 'Dose policy', tags: ['disagree'] },
  { n: 4, title: 'Severe toxicity by genotype', tags: ['mine'] },
  { n: 5, title: 'Tumour types', tags: ['flagged', 'disagree'] },
  { n: 6, title: 'Follow-up length', tags: [] },
]

const STEPS = ['Find the paper', 'Grade the evidence', 'QC', 'Published']

const fromHash = (): Workspace => {
  const h = location.hash.replace('#/', '')
  return WORKSPACES.some((w) => w.value === h) ? (h as Workspace) : 'author'
}

export default function ChoiceSketch() {
  const [xray, setXray] = useState(true)
  const [commitOnClick, setCommitOnClick] = useState(false)
  const [workspace, setWorkspace] = useState<Workspace>(fromHash)
  useEffect(() => {
    const on = () => setWorkspace(fromHash())
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return (
    <XrayContext.Provider value={xray}>
      <Rules />
      <Inputs />
      <div className="ch-bar">
        <Checkbox
          label="X-ray: name each control and say why it was picked"
          checked={xray}
          onChange={(e) => setXray(e.target.checked)}
        />
        <Checkbox
          label="The verdict saves the moment you pick it"
          checked={commitOnClick}
          onChange={(e) => setCommitOnClick(e.target.checked)}
        />
      </div>
      <section className="ch-app" aria-label="The pretend app">
        <Named
          name="Tabs, link mode"
          why="goes to another page; the address changes and Back works"
          keys="Tab to a link, Enter"
        >
          <TabLinks
            label="Workspace"
            tabs={WORKSPACES}
            current={workspace}
            href={(v) => `#/${v}`}
          />
        </Named>
        <p className="ch-address">
          Address: <code>/sketches/choice#/{workspace}</code>
        </p>
        {workspace === 'author' ? (
          <Author commitOnClick={commitOnClick} />
        ) : (
          <EmptyState
            title={`The ${workspace === 'qc' ? 'QC' : 'Leader'} workspace`}
          >
            A different page in a real app. Use your browser’s Back button: it
            returns to Author, because these tabs are links.
          </EmptyState>
        )}
      </section>
      <details className="ch-judge">
        <summary>What to judge</summary>
        <ul>
          <li>
            The workspace tabs and the “Excerpt / Source text” tabs look the
            same but behave differently (one changes the address). Should they
            look different?
          </li>
          <li>
            “Density” (pick one) and “Only show” (pick several) sit side by
            side. Can you tell which is which before clicking?
          </li>
          <li>
            Verdict cards vs the plain radio list for evidence level: is the
            line “needs a sentence per option” the right one?
          </li>
          <li>
            Turn on “saves the moment you pick it”. Is a verdict that commits on
            click calmer or scarier than one with a Save button?
          </li>
          <li>
            “Send to QC” is a button with a question, not a step you click in
            the stepper. Does that feel right?
          </li>
        </ul>
      </details>
    </XrayContext.Provider>
  )
}

function Author({ commitOnClick }: { commitOnClick: boolean }) {
  const [density, setDensity] = useState<'compact' | 'comfortable'>('compact')
  const [only, setOnly] = useState<Filter[]>([])
  const [view, setView] = useState<'excerpt' | 'text'>('excerpt')
  const [verdict, setVerdict] = useState<Verdict>()
  const [level, setLevel] = useState<
    '1a' | '1b' | '2a' | '2b' | '3' | '4' | null
  >(null)
  const [save, setSave] = useState<'clean' | 'dirty' | 'saving' | 'saved'>(
    'clean',
  )
  const [asking, setAsking] = useState(false)
  const [stage, setStage] = useState(1)
  const sent = stage >= 2
  const shown = TASKS.filter((t) => only.every((f) => t.tags.includes(f)))

  const pickVerdict = (v: Verdict) => {
    setVerdict(v)
    if (!commitOnClick) return setSave('dirty')
    setSave('saving')
    setTimeout(() => setSave('saved'), 800)
  }

  return (
    <div className="ch-author">
      <Named
        name="Stepper"
        why="where this task is in an ordered process; it shows, it isn’t clicked"
        keys="none, it is read"
      >
        <Stepper label="Task 4’s progress" steps={STEPS} current={stage} />
      </Named>
      <div className="ch-split" data-density={density}>
        <aside className="ch-list" aria-label="Tasks">
          <div className="ch-filters">
            <Named
              name="SegmentedControl"
              why="one of two short options, takes effect now"
              keys="arrows"
            >
              <SegmentedControl
                label="Density"
                value={density}
                onChange={setDensity}
                options={[
                  { value: 'compact', label: 'Compact' },
                  { value: 'comfortable', label: 'Comfortable' },
                ]}
              />
            </Named>
            <Named
              name="ToggleGroup"
              why="several filters, each on or off"
              keys="Tab to each, Space"
            >
              <ToggleGroup
                label="Only show"
                value={only}
                onChange={setOnly}
                options={[
                  { value: 'mine', label: 'Mine' },
                  { value: 'flagged', label: 'Flagged' },
                  { value: 'disagree', label: 'Disagreements' },
                ]}
              />
            </Named>
          </div>
          <p className="note">
            {shown.length} of {TASKS.length} tasks
          </p>
          <ol className="ch-tasks">
            {shown.map((t) => (
              <li key={t.n} aria-current={t.n === 4 || undefined}>
                <span>Task {t.n}</span> {t.title}
              </li>
            ))}
          </ol>
        </aside>
        <div className="ch-task">
          <h2>Task 4 · Severe toxicity by genotype</h2>
          <Named
            name="Tabs, panel mode"
            why="swaps what is shown here; the address stays"
            keys="arrows between tabs, Tab into the panel"
          >
            <TabPanels
              label="The evidence"
              value={view}
              onChange={setView}
              tabs={[
                { value: 'excerpt', label: 'Excerpt' },
                { value: 'text', label: 'Source text' },
              ]}
            >
              {view === 'excerpt' ? (
                <blockquote>
                  “Severe (grade 3 or higher) toxicity occurred in 46% of
                  carriers and 22% of non-carriers.”
                </blockquote>
              ) : (
                <p className="ch-source">
                  Results: Severe (grade 3 or higher) toxicity occurred in 46%
                  of carriers and 22% of non-carriers. Conclusions: Carrier
                  status remained the strongest predictor of severe toxicity
                  after adjustment.
                </p>
              )}
            </TabPanels>
          </Named>
          {sent && (
            <Notice tone="info" title="Sent to QC">
              <p>Its answers are locked while QC checks them.</p>
            </Notice>
          )}
          <Named
            name="ChoiceCards"
            why="one verdict, and each needs a sentence to explain it"
            keys="arrows; Tab leaves the group"
          >
            <ChoiceCards
              legend="What does this passage do for the claim?"
              name="verdict"
              value={verdict}
              onChange={pickVerdict}
              disabled={sent}
              options={[
                {
                  value: 'supports',
                  label: 'Supports',
                  description: 'Says what the claim says, in this population.',
                  tone: 'purple',
                },
                {
                  value: 'qualifies',
                  label: 'Qualifies',
                  description: 'Agrees, but only in part or with a caveat.',
                  tone: 'blue',
                },
                {
                  value: 'contradicts',
                  label: 'Contradicts',
                  description: 'Says the opposite, or finds no effect.',
                  tone: 'red',
                },
                {
                  value: 'unrelated',
                  label: 'Not about this',
                  description: 'About something else; drop the link.',
                  tone: 'grey',
                },
              ]}
            />
          </Named>
          {commitOnClick && (
            <StatusLine
              tone={
                save === 'saving' ? 'busy' : save === 'saved' ? 'done' : 'quiet'
              }
            >
              {save === 'saving'
                ? 'Saving…'
                : save === 'saved'
                  ? 'Verdict saved'
                  : 'Pick a verdict; it saves at once'}
            </StatusLine>
          )}
          <Named
            name="RadioGroup"
            why="one of many options with plain labels, part of the form"
            keys="arrows"
          >
            <fieldset className="ch-plain" disabled={sent}>
              <RadioGroup
                label="Level of evidence"
                name="level"
                value={level}
                onChange={(v) => {
                  setLevel(v)
                  setSave('dirty')
                }}
                options={[
                  { value: '1a', label: '1A: a guideline or FDA label' },
                  { value: '1b', label: '1B: replicated in cohorts' },
                  { value: '2a', label: '2A: a known functional variant' },
                  { value: '2b', label: '2B: one significant study' },
                  { value: '3', label: '3: a single, unreplicated study' },
                  { value: '4', label: '4: case reports or in vitro' },
                ]}
              />
            </fieldset>
          </Named>
          <div className="ch-actions">
            {!commitOnClick && (
              <Button
                variant="secondary"
                disabled={sent || save !== 'dirty'}
                onClick={() => setSave('saved')}
              >
                {save === 'saved' ? 'Saved' : 'Save'}
              </Button>
            )}
            <Named
              name="Button + ConfirmDialog"
              why="moves the task to its next stage; can’t be undone here"
              keys="Enter, then a question"
            >
              {sent ? (
                <Button variant="text" onClick={() => setStage(1)}>
                  Reset the sketch
                </Button>
              ) : (
                <Button disabled={!verdict} onClick={() => setAsking(true)}>
                  Send to QC
                </Button>
              )}
            </Named>
          </div>
          <ConfirmDialog
            open={asking}
            title="Send task 4 to QC?"
            confirm="Send to QC"
            onCancel={() => setAsking(false)}
            onConfirm={() => {
              setAsking(false)
              setStage(2)
            }}
          >
            <p>
              QC will check your verdict and evidence level. You can’t change
              them while it does.
            </p>
          </ConfirmDialog>
        </div>
      </div>
    </div>
  )
}

function Rules() {
  return (
    <table className="ch-rules">
      <caption>
        First ask: does it change <em>where you are</em>, or{' '}
        <em>what is chosen</em>?
      </caption>
      <thead>
        <tr>
          <th scope="col"></th>
          <th scope="col">Use it when</th>
          <th scope="col">Picks</th>
          <th scope="col">Keys</th>
        </tr>
      </thead>
      <tbody>
        <tr className="ch-rules-group">
          <th scope="rowgroup" colSpan={4}>
            Where you are
          </th>
        </tr>
        <tr>
          <th scope="row">Tabs, link mode</th>
          <td>Peers you go between; each has its own address</td>
          <td>A page</td>
          <td>Tab, Enter</td>
        </tr>
        <tr>
          <th scope="row">Tabs, panel mode</th>
          <td>Views of the same thing, swapped in place</td>
          <td>A panel</td>
          <td>Arrows</td>
        </tr>
        <tr>
          <th scope="row">Stepper</th>
          <td>Showing progress through ordered stages</td>
          <td>Nothing: it shows</td>
          <td>None</td>
        </tr>
        <tr>
          <th scope="row">Button + ConfirmDialog</th>
          <td>Moving a record to its next stage</td>
          <td>An action, after a question</td>
          <td>Enter</td>
        </tr>
        <tr className="ch-rules-group">
          <th scope="rowgroup" colSpan={4}>
            What is chosen
          </th>
        </tr>
        <tr>
          <th scope="row">SegmentedControl</th>
          <td>2 to 5 short options that take effect at once</td>
          <td>One</td>
          <td>Arrows</td>
        </tr>
        <tr>
          <th scope="row">RadioGroup</th>
          <td>Many options, or long plain labels, in a form</td>
          <td>One</td>
          <td>Arrows</td>
        </tr>
        <tr>
          <th scope="row">ChoiceCards</th>
          <td>A few options that each need a sentence; may save on click</td>
          <td>One</td>
          <td>Arrows</td>
        </tr>
        <tr>
          <th scope="row">ToggleGroup</th>
          <td>Options each switched on or off</td>
          <td>Any number</td>
          <td>Tab, Space</td>
        </tr>
      </tbody>
    </table>
  )
}

/** The browser's checkbox and radio beside the proposed ones. */
function Inputs() {
  const set = (cls: string, title: string) => (
    <fieldset className={`ch-inputs ${cls}`}>
      <legend>{title}</legend>
      <label>
        <input type="checkbox" defaultChecked /> Checked
      </label>
      <label>
        <input type="checkbox" /> Not checked
      </label>
      <label>
        <input type="checkbox" defaultChecked disabled /> Disabled
      </label>
      <label>
        <input type="radio" name={`${cls}-r`} defaultChecked /> Picked
      </label>
      <label>
        <input type="radio" name={`${cls}-r`} /> Not picked
      </label>
    </fieldset>
  )
  return (
    <div className="ch-inputs-row">
      {set('sk-native', 'Browser default')}
      {set('sk-proposed', 'Proposed')}
    </div>
  )
}
