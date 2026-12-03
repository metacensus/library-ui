// Sketch 7: the frame around a page's work: its header, links to the things
// it names, labels for its icons, and two panes side by side.
import { Button, Checkbox, Popover } from '@metacensus/library-ui'
import { useState } from 'react'
import { Card, StatusChip } from '../cards/parts'
import { Named, XrayContext } from '../choice/parts'
import {
  EntityRef,
  IconButton,
  PageHeader,
  SplitView,
  type Entity,
} from './parts'

const PAPER: Entity = {
  kind: 'paper',
  id: 'paper-1',
  name: 'Genotype-guided fluoropyrimidine dosing',
  authors: 'Example, Sample and Placeholder',
  year: 2026,
  pages: 2,
}
const REVIEWER: Entity = {
  kind: 'person',
  id: 'b-sample',
  name: 'B. Sample',
  role: 'Author',
  open: 3,
}
const OTHER_TASK: Entity = {
  kind: 'task',
  id: 'task-3',
  name: 'Task 3 · Dose policy',
  status: <StatusChip tone="caution">Needs changes</StatusChip>,
  assignee: 'B. Sample',
}

export default function FrameSketch() {
  const [xray, setXray] = useState(true)
  const [narrow, setNarrow] = useState(false)
  const [plain, setPlain] = useState(false)
  const [reset, setReset] = useState(0)
  const [flagged, setFlagged] = useState(false)
  const [copied, setCopied] = useState(false)
  return (
    <XrayContext.Provider value={xray}>
      <Rules />
      <div className="pf-bar" aria-label="Simulate" role="group">
        <Checkbox
          label="X-ray: name each element and say why it was picked"
          checked={xray}
          onChange={(e) => setXray(e.target.checked)}
        />
        <Checkbox
          label="Narrow screen"
          checked={narrow}
          onChange={(e) => setNarrow(e.target.checked)}
        />
        <Checkbox
          label="Use title= instead (the pattern to compare against)"
          checked={plain}
          onChange={(e) => setPlain(e.target.checked)}
        />
        <Button variant="secondary" onClick={() => setReset((n) => n + 1)}>
          Reset the split
        </Button>
      </div>
      <section
        className="pf-app"
        data-narrow={narrow || undefined}
        aria-label="The pretend app"
      >
        <Named
          name="PageHeader"
          why="where you are, what this is, its state, what you can do"
          keys="Tab through crumbs and actions"
        >
          <PageHeader
            breadcrumb={[
              { label: 'QC', href: '#qc' },
              { label: 'Severe toxicity', href: '#topic' },
            ]}
            title="Task 4 · Severe toxicity by genotype"
            level={2}
            status={<StatusChip tone="progress">In QC</StatusChip>}
            description="Check the author’s verdict against the paper, then approve it or send it back."
            actions={
              <>
                <Named
                  name="IconButton + Tooltip"
                  why="an icon alone needs a name; the tooltip shows it"
                  keys="focus shows it, Escape hides it"
                >
                  <div className="pf-icons">
                    <IconButton
                      icon={<FlagIcon filled={flagged} />}
                      label={flagged ? 'Unflag' : 'Flag for the leader'}
                      pressed={flagged}
                      onClick={() => setFlagged(!flagged)}
                      plainTitle={plain}
                    />
                    <IconButton
                      icon={<LinkIcon />}
                      label={
                        copied ? 'Link copied' : 'Copy a link to this task'
                      }
                      onClick={() => setCopied(true)}
                      plainTitle={plain}
                    />
                  </div>
                </Named>
                <Button variant="secondary">Send back</Button>
                <Button>Approve</Button>
              </>
            }
          />
        </Named>
        <Named
          name="SplitView"
          why="the work beside its source; drag or arrow the divider"
          keys="arrows (Shift for big steps), Home, End, Enter resets"
        >
          <SplitView
            label="Resize the task and the paper"
            storageKey="sketch-frame-split"
            defaultShare={0.45}
            resetNonce={reset}
            start={
              <div className="pf-task">
                <Named
                  name="EntityRef"
                  why="names a paper, task or person; hover or focus previews it"
                  keys="Tab, Enter opens, Escape hides the preview"
                >
                  <p>
                    <EntityRef
                      entity={REVIEWER}
                      href="#people/b-sample"
                      plainTitle={plain}
                    />{' '}
                    graded a passage from{' '}
                    <EntityRef
                      entity={PAPER}
                      href="#papers/1"
                      plainTitle={plain}
                    />{' '}
                    as <strong>Supports</strong>. The same passage was graded
                    differently in{' '}
                    <EntityRef
                      entity={OTHER_TASK}
                      href="#tasks/3"
                      plainTitle={plain}
                    />
                    .
                  </p>
                </Named>
                <Card
                  title="Passage 1"
                  meta="Page 1 · found by the extractor"
                  status={<StatusChip tone="positive">Exact quote</StatusChip>}
                >
                  <blockquote className="pf-quote">
                    “Severe (grade 3 or higher) toxicity occurred in 46% of
                    carriers and 22% of non-carriers.”
                  </blockquote>
                  <Named
                    name="Popover"
                    why="rich content you may click or read at length"
                    keys="Enter opens, Escape closes, focus moves in"
                  >
                    <Popover trigger="Why Supports?" variant="text">
                      <div className="pf-popover">
                        <p>
                          <strong>Author’s reason</strong>
                        </p>
                        <p>
                          The quote gives both rates in this population, so it
                          says what the claim says.
                        </p>
                        <p>
                          <a href="#guide/supports">
                            Read the grading guide for Supports
                          </a>
                        </p>
                      </div>
                    </Popover>
                  </Named>
                </Card>
              </div>
            }
            end={
              <div className="pf-paper" aria-label="The paper (placeholder)">
                <p className="pf-paper-head">The paper · page 1 of 2</p>
                <div className="pf-page" aria-hidden>
                  {Array.from({ length: 14 }, (_, i) => (
                    <span
                      key={i}
                      className="pf-line"
                      data-mark={i === 6 || undefined}
                      style={{ inlineSize: `${70 + ((i * 37) % 30)}%` }}
                    />
                  ))}
                </div>
              </div>
            }
          />
        </Named>
      </section>
      <details className="pf-judge">
        <summary>What to judge</summary>
        <ul>
          <li>
            Hover the ⚑ and ⧉ buttons, then tab to them. Now turn on “title=”
            and do the same. Which one would you trust a new reviewer to find?
          </li>
          <li>
            Do the kind glyphs on the links (▤ paper, ☐ task, ◉ person) help, or
            is the preview enough?
          </li>
          <li>
            “Why Supports?” is a Popover, not a tooltip, because it holds a
            link. Is the line between the two clear?
          </li>
          <li>
            Drag the divider, then reload: the split is remembered. Should it be
            remembered per page, or once for the whole app?
          </li>
          <li>
            Turn on “Narrow screen”: the panes stack and the divider goes.
            Should the paper come first or second when stacked?
          </li>
          <li>Breadcrumb or a single back link: which reads better here?</li>
        </ul>
      </details>
    </XrayContext.Provider>
  )
}

function Rules() {
  return (
    <table className="pf-rules">
      <caption>Which one shows extra about a thing?</caption>
      <thead>
        <tr>
          <th scope="col"></th>
          <th scope="col">Use it for</th>
          <th scope="col">Holds</th>
          <th scope="col">Opens on</th>
          <th scope="col">Screen readers</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">Tooltip</th>
          <td>The name of a control that shows only an icon</td>
          <td>A few words, nothing to click</td>
          <td>Hover after a moment, or focus</td>
          <td>The words are the control’s name</td>
        </tr>
        <tr>
          <th scope="row">EntityRef preview</th>
          <td>A glance at a paper, task or person a sentence names</td>
          <td>A few facts; the link itself opens it</td>
          <td>Hover or focus on the link</td>
          <td>Kind said in words; preview is its description</td>
        </tr>
        <tr>
          <th scope="row">Popover</th>
          <td>Rich content you may read or click</td>
          <td>Anything, links and buttons included</td>
          <td>A click on its button</td>
          <td>A dialog; focus moves in, Escape returns</td>
        </tr>
        <tr className="pf-rules-not">
          <th scope="row">title=</th>
          <td>Nothing we ship</td>
          <td>Plain text, styled by the browser</td>
          <td>Slow hover only; never on focus or touch</td>
          <td>Read inconsistently, often not at all</td>
        </tr>
      </tbody>
    </table>
  )
}

/** Stroke icons in currentColor, drawn on a 24-unit grid. */
function FlagIcon({ filled }: { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24">
      <path
        d="M5 21V4m0 0h11l-2 4 2 4H5"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function LinkIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none">
      <path
        d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
