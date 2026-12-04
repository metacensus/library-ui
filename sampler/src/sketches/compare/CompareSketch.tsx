// Sketch 6: two versions of one answer, side by side, differences marked,
// resolved field by field.
import {
  Button,
  Card,
  Checkbox,
  Notice,
  SegmentedControl,
  StatusChip,
} from '@metacensus/library-ui'
import { useState, type ReactNode } from 'react'
import { Named, XrayContext } from '../choice/parts'
import { StatusLine } from '../feedback/parts'
import { DiffLegend, ListDiff, TextDiff } from './parts'

type Layout = 'side' | 'inline' | 'stacked'
type CaseId = 'qc' | 'refused'
type Pick = 'a' | 'b'
type Value = string | string[]
type Field = {
  id: string
  label: string
  kind: 'choice' | 'text' | 'list'
  values: [Value, Value]
}

const NOTE_A =
  'Severe toxicity was 46% in carriers against 22% in non-carriers, consistent with the guideline. Table 1 gives the counts.'
const NOTE_B =
  'Severe toxicity was 46% in carriers against 22% in non-carriers, but the cohort was not randomised. Table 1 gives the counts by starting dose.'
const P1 = 'Abstract, p. 1: “46% of carriers and 22% of non-carriers”'
const P2 = 'Table 1, p. 2: “46%”'
const P3 = 'Results, p. 2: “odds ratio of 2.9”'
const P4 = 'Discussion, p. 2: “this cohort was not randomised”'

const FIELDS: Field[] = [
  {
    id: 'verdict',
    label: 'Verdict',
    kind: 'choice',
    values: ['Supports', 'Qualifies'],
  },
  {
    id: 'level',
    label: 'Level of evidence',
    kind: 'choice',
    values: ['1B', '1B'],
  },
  {
    id: 'cohort',
    label: 'Cohort size',
    kind: 'choice',
    values: ['1,284', '1,284'],
  },
  {
    id: 'rate',
    label: 'Severe toxicity, carriers',
    kind: 'choice',
    values: ['46%', '46%'],
  },
  { id: 'note', label: 'Note', kind: 'text', values: [NOTE_A, NOTE_B] },
  {
    id: 'passages',
    label: 'Linked passages',
    kind: 'list',
    values: [
      [P1, P2, P3],
      [P1, P2, P4],
    ],
  },
]

const CASES: Record<
  CaseId,
  {
    a: string
    b: string
    aShort: string
    bShort: string
    keepA: string
    keepB: string
  }
> = {
  qc: {
    a: 'Reviewer A · A. Example',
    b: 'Reviewer B · C. Placeholder',
    aShort: 'A',
    bShort: 'B',
    keepA: 'A’s',
    keepB: 'B’s',
  },
  refused: {
    a: 'Yours, not saved',
    b: 'Saved by B. Sample at 10:41',
    aShort: 'yours',
    bShort: 'theirs',
    keepA: 'Mine',
    keepB: 'Theirs',
  },
}

const same = (f: Field) =>
  JSON.stringify(f.values[0]) === JSON.stringify(f.values[1])

const time = (d: Date) =>
  d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export default function CompareSketch() {
  const [xray, setXray] = useState(true)
  const [layout, setLayout] = useState<Layout>('side')
  const [hideSame, setHideSame] = useState(true)
  const [caseId, setCaseId] = useState<CaseId>('qc')
  return (
    <XrayContext.Provider value={xray}>
      <Rules />
      <div className="cp-split">
        <Resolver
          key={caseId}
          caseId={caseId}
          layout={layout}
          hideSame={hideSame}
        />
        <aside className="cp-sim" aria-label="Simulate">
          <h2>Simulate</h2>
          <SegmentedControl
            label="The two versions are"
            value={caseId}
            onChange={setCaseId}
            options={[
              { value: 'qc', label: 'Two reviewers' },
              { value: 'refused', label: 'A refused save' },
            ]}
          />
          <SegmentedControl
            label="Layout"
            value={layout}
            onChange={setLayout}
            options={[
              { value: 'side', label: 'Side by side' },
              { value: 'inline', label: 'Inline' },
              { value: 'stacked', label: 'Stacked' },
            ]}
          />
          <Checkbox
            label="Fold the fields that match"
            checked={hideSame}
            onChange={(e) => setHideSame(e.target.checked)}
          />
          <Checkbox
            label="X-ray: name each part and say why"
            checked={xray}
            onChange={(e) => setXray(e.target.checked)}
          />
          <details>
            <summary>What to judge</summary>
            <ul>
              <li>
                Side by side, inline, stacked: which reads fastest for the note?
                For the verdict? Should the layout pick itself by width?
              </li>
              <li>
                Are struck-through and underlined words clear without the
                colour? Try reading the note diff in grey.
              </li>
              <li>
                Is folding the matching fields right, or do you want to see them
                to trust the comparison?
              </li>
              <li>
                Picking per field: is “Keep A’s / B’s” enough, or do you need
                “Write my own” for the note?
              </li>
              <li>
                In the refused save, are “Keep all mine” and “Take all theirs”
                worth having beside the per-field picks?
              </li>
            </ul>
          </details>
        </aside>
      </div>
    </XrayContext.Provider>
  )
}

function Resolver({
  caseId,
  layout,
  hideSame,
}: {
  caseId: CaseId
  layout: Layout
  hideSame: boolean
}) {
  const c = CASES[caseId]
  const [picks, setPicks] = useState<Record<string, Pick>>({})
  const [saved, setSaved] = useState<Date>()
  const differing = FIELDS.filter((f) => !same(f))
  const matching = FIELDS.filter(same)
  const resolved = differing.filter((f) => picks[f.id]).length
  const done = resolved === differing.length
  const pick = (id: string, p: Pick) => {
    setPicks((all) => ({ ...all, [id]: p }))
    setSaved(undefined)
  }
  const pickAll = (p: Pick) => {
    setPicks(Object.fromEntries(differing.map((f) => [f.id, p])))
    setSaved(undefined)
  }
  const shown = hideSame ? differing : FIELDS

  const status = (f: Field) =>
    same(f) ? (
      <StatusChip tone="neutral">Same</StatusChip>
    ) : picks[f.id] ? (
      <StatusChip tone="positive">
        {`Keeping ${picks[f.id] === 'a' ? c.aShort : c.bShort}`}
      </StatusChip>
    ) : (
      <StatusChip tone="caution">Differs</StatusChip>
    )

  const keep = (f: Field) =>
    same(f) ? null : (
      <SegmentedControl
        label={<span className="cp-hidden">Keep for {f.label}</span>}
        value={(picks[f.id] ?? '') as Pick}
        onChange={(v) => pick(f.id, v as Pick)}
        options={[
          { value: 'a', label: c.keepA },
          { value: 'b', label: c.keepB },
        ]}
      />
    )

  return (
    <section className="cp-app" aria-label="The pretend app">
      <header className="cp-head">
        <div>
          <p className="note">Task 4 · Severe toxicity by genotype</p>
          <h2>
            {caseId === 'qc'
              ? 'QC: the reviewers disagree'
              : 'Your save was refused'}
          </h2>
        </div>
        {caseId === 'refused' && (
          <div className="cp-bulk">
            <Button variant="secondary" onClick={() => pickAll('a')}>
              Keep all mine
            </Button>
            <Button variant="secondary" onClick={() => pickAll('b')}>
              Take all theirs
            </Button>
          </div>
        )}
      </header>
      {caseId === 'refused' && (
        <Notice tone="info" title="B. Sample saved this task first">
          <p>
            Nothing of yours is lost: your answer is shown first. Keep yours or
            take theirs field by field, then save the result.
          </p>
        </Notice>
      )}
      <Named
        name="DiffLegend"
        why="what the marks mean, once per comparison"
        keys="none, it is read"
      >
        <DiffLegend before={c.a} after={c.b} />
      </Named>
      <Named
        name={
          layout === 'side'
            ? 'Compare, side by side'
            : layout === 'inline'
              ? 'Compare, inline'
              : 'Compare, stacked'
        }
        why={
          layout === 'side'
            ? 'each version as written, row by row; wide screens'
            : layout === 'inline'
              ? 'only the change, in one line; text changed a little'
              : 'one card per field, versions one above the other; narrow screens'
        }
        keys="Tab through each Keep choice, arrows pick"
      >
        {layout === 'stacked' ? (
          <div className="cp-cards">
            {shown.map((f) => (
              <Card
                key={f.id}
                title={f.label}
                level={3}
                status={status(f)}
                actions={keep(f)}
              >
                {same(f) ? (
                  <Value field={f} show="before" />
                ) : (
                  <>
                    <div className="cp-side-block">
                      <p className="cp-side-label">{c.a}</p>
                      <Value field={f} show="before" />
                    </div>
                    <div className="cp-side-block">
                      <p className="cp-side-label">{c.b}</p>
                      <Value field={f} show="after" />
                    </div>
                  </>
                )}
              </Card>
            ))}
          </div>
        ) : (
          <table className="cp-table" data-layout={layout}>
            <thead>
              <tr>
                <th scope="col">Field</th>
                {layout === 'side' ? (
                  <>
                    <th scope="col">{c.a}</th>
                    <th scope="col">{c.b}</th>
                  </>
                ) : (
                  <th scope="col">
                    Change, {c.aShort} → {c.bShort}
                  </th>
                )}
                <th scope="col">Keep</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((f) => (
                <tr key={f.id} data-same={same(f) || undefined}>
                  <th scope="row">
                    {f.label}
                    <div>{status(f)}</div>
                  </th>
                  {layout === 'side' ? (
                    same(f) ? (
                      <td colSpan={2}>
                        <Value field={f} show="before" />
                      </td>
                    ) : (
                      <>
                        <td>
                          <Value field={f} show="before" />
                        </td>
                        <td>
                          <Value field={f} show="after" />
                        </td>
                      </>
                    )
                  ) : (
                    <td>
                      <Value field={f} show="unified" />
                    </td>
                  )}
                  <td>{keep(f)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Named>
      {hideSame && (
        <Named
          name="Card, collapsible"
          why="the fields that match, out of the way but there to check"
          keys="Enter or Space on the title"
        >
          <Card
            title={`${matching.length} fields match`}
            level={3}
            collapsible
            foldedSummary={matching.map((f) => f.label).join(', ')}
          >
            <dl className="cp-same">
              {matching.map((f) => (
                <div key={f.id}>
                  <dt>{f.label}</dt>
                  <dd>{String(f.values[0])}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </Named>
      )}
      <div className="cp-save">
        <Button disabled={!done} onClick={() => setSaved(new Date())}>
          {caseId === 'qc' ? 'Save the agreed answer' : 'Save the result'}
        </Button>
        <StatusLine tone={saved ? 'done' : 'quiet'}>
          {saved
            ? `Saved, confirmed ${time(saved)}`
            : `${resolved} of ${differing.length} differences resolved`}
        </StatusLine>
      </div>
    </section>
  )
}

function Value({
  field,
  show,
}: {
  field: Field
  show: 'before' | 'after' | 'unified'
}): ReactNode {
  const [a, b] = field.values
  if (field.kind === 'text')
    return <TextDiff before={a as string} after={b as string} show={show} />
  if (field.kind === 'list')
    return <ListDiff before={a as string[]} after={b as string[]} show={show} />
  if (a === b) return <p className="cp-text">{a}</p>
  if (show === 'before') return <p className="cp-text cp-choice">{a}</p>
  if (show === 'after') return <p className="cp-text cp-choice">{b}</p>
  return <TextDiff before={a as string} after={b as string} show="unified" />
}

function Rules() {
  return (
    <table className="cp-rules">
      <caption>Which comparison?</caption>
      <thead>
        <tr>
          <th scope="col"></th>
          <th scope="col">Fits when</th>
          <th scope="col">Shows</th>
          <th scope="col">Breaks down when</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">Side by side</th>
          <td>Two versions of a record, on a wide screen</td>
          <td>
            Each version as written; removals on the left, additions on the
            right
          </td>
          <td>The screen is narrow, or the texts are long and differ a lot</td>
        </tr>
        <tr>
          <th scope="row">Inline</th>
          <td>A text changed a little</td>
          <td>Only the change, struck and underlined in one line</td>
          <td>The versions are rewrites: the line becomes a tangle</td>
        </tr>
        <tr>
          <th scope="row">Stacked</th>
          <td>A narrow screen, or many fields</td>
          <td>One card per field, the versions one above the other</td>
          <td>You want to scan all fields at once</td>
        </tr>
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={4}>
            In every layout: differences are marked with words and lines, not
            colour alone; matching fields can fold away; each difference is
            resolved where it is shown.
          </td>
        </tr>
      </tfoot>
    </table>
  )
}
