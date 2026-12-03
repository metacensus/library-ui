// Sketch 4: one Card in three behaviours, and a StatusChip whose tone means
// the same thing everywhere.
import {
  Button,
  Checkbox,
  Chip,
  DescriptionList,
  SegmentedControl,
} from '@metacensus/library-ui'
import { useEffect, useState } from 'react'
import { Named, XrayContext } from '../choice/parts'
import { Card, StatusChip, type StatusTone } from './parts'

type Task = {
  n: number
  title: string
  who: string
  when: string
  status: [StatusTone, string]
  passages: number
}

const TASKS: Task[] = [
  {
    n: 3,
    title: 'Dose policy',
    who: 'C. Placeholder',
    when: 'yesterday',
    status: ['caution', 'Needs changes'],
    passages: 2,
  },
  {
    n: 4,
    title: 'Severe toxicity by genotype',
    who: 'A. Example',
    when: '2 hours ago',
    status: ['progress', 'In review'],
    passages: 3,
  },
  {
    n: 5,
    title: 'Tumour types',
    who: 'B. Sample',
    when: '3 days ago',
    status: ['positive', 'Approved'],
    passages: 2,
  },
  {
    n: 6,
    title: 'Follow-up length',
    who: 'nobody yet',
    when: '',
    status: ['neutral', 'Not started'],
    passages: 0,
  },
  {
    n: 7,
    title: 'Toxicity-related deaths',
    who: 'A. Example',
    when: 'today',
    status: ['problem', 'Paper not found'],
    passages: 0,
  },
]

type Passage = {
  id: string
  page: number
  where: string
  quote: string
  match: [StatusTone, string]
  relation: string
  foundBy: string
}

const PASSAGES: Passage[] = [
  {
    id: 'p1',
    page: 1,
    where: 'Abstract',
    quote:
      'Severe (grade 3 or higher) toxicity occurred in 46% of carriers and 22% of non-carriers.',
    match: ['positive', 'Exact quote'],
    relation: 'Supports',
    foundBy: 'Extractor v3',
  },
  {
    id: 'p2',
    page: 2,
    where: 'Table 1',
    quote: 'All carriers · 91 · 42 · 46%',
    match: ['caution', 'Approximate'],
    relation: 'Supports',
    foundBy: 'Extractor v3, moved by A. Example',
  },
  {
    id: 'p3',
    page: 2,
    where: 'Discussion',
    quote: 'but this cohort was not randomised',
    match: ['problem', 'Not found in this copy'],
    relation: 'Qualifies',
    foundBy: 'A. Example',
  },
]

type Review = 'open' | 'accepted' | 'flagged'

const fromHash = () => {
  const n = Number(location.hash.match(/task-(\d+)/)?.[1])
  return TASKS.some((t) => t.n === n) ? n : 4
}

export default function CardsSketch() {
  const [xray, setXray] = useState(true)
  const [colourOnly, setColourOnly] = useState(false)
  const [task, setTask] = useState(fromHash)
  const [assigned, setAssigned] = useState<number[]>([])
  const [reviews, setReviews] = useState<Record<string, Review>>({})
  useEffect(() => {
    const on = () => setTask(fromHash())
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  const current = TASKS.find((t) => t.n === task)!
  const status = (tone: StatusTone, words: string) => (
    <StatusChip tone={tone} colourOnly={colourOnly}>
      {words}
    </StatusChip>
  )
  return (
    <XrayContext.Provider value={xray}>
      <Rules />
      <div className="cd-bar">
        <Checkbox
          label="X-ray: name each card and chip and say why"
          checked={xray}
          onChange={(e) => setXray(e.target.checked)}
        />
        <SegmentedControl
          label="Show states as"
          value={colourOnly ? 'colour' : 'words'}
          onChange={(v) => setColourOnly(v === 'colour')}
          options={[
            { value: 'words', label: 'StatusChip (proposed)' },
            { value: 'colour', label: 'Colour dot only' },
          ]}
        />
      </div>
      <section className="cd-app" aria-label="The pretend app">
        <h2 className="cd-app-title">QC queue</h2>
        <div className="cd-split">
          <Named
            name="Card, link mode"
            why="each card goes to a task; the title is the one link, stretched over the card"
            keys="Tab to the title, Enter; Tab again to its button"
          >
            <ul className="cd-list" role="list">
              {TASKS.map((t) => (
                <li key={t.n}>
                  <Card
                    title={`Task ${t.n} · ${t.title}`}
                    href={`#task-${t.n}`}
                    current={t.n === task}
                    meta={
                      t.when
                        ? `${assigned.includes(t.n) ? 'You' : t.who} · ${t.when}`
                        : assigned.includes(t.n)
                          ? 'You'
                          : t.who
                    }
                    status={status(...t.status)}
                    tags={
                      <>
                        <Chip family="grey">
                          {t.passages} passage{t.passages === 1 ? '' : 's'}
                        </Chip>
                        {!assigned.includes(t.n) && t.n !== 4 && (
                          <Button
                            variant="text"
                            onClick={() => setAssigned([...assigned, t.n])}
                          >
                            Assign to me
                          </Button>
                        )}
                      </>
                    }
                  />
                </li>
              ))}
            </ul>
          </Named>
          <div className="cd-detail">
            <h3 className="cd-detail-title">
              Task {current.n} · {current.title}
            </h3>
            <Named
              name="Card, collapsible"
              why="detail most people skip; its summary stays visible folded"
              keys="Enter or Space on the title"
            >
              <Card
                title="How these passages were found"
                level={4}
                collapsible
                summary="Extractor v3 on 30 Nov 2026 · 3 passages, 1 approximate, 1 not found"
              >
                <p>
                  The extractor searched the paper for each claim’s numbers and
                  phrases, then a reviewer moved one passage by hand. A passage
                  is “approximate” when its words were found again in a newer
                  copy of the paper, but not exactly.
                </p>
                <DescriptionList
                  items={[
                    { label: 'Tool', value: 'Extractor v3.2' },
                    { label: 'Run', value: '30 Nov 2026, 14:02' },
                    { label: 'Paper', value: 'sha256 35dcc8c1…' },
                  ]}
                />
              </Card>
            </Named>
            {current.passages === 0 ? (
              <p className="note">This task has no passages yet.</p>
            ) : (
              <Named
                name="Card, plain"
                why="a container: header, tags, content, actions; it isn’t clicked itself"
                keys="Tab to its buttons"
              >
                <ul className="cd-list" role="list">
                  {PASSAGES.slice(0, current.passages).map((p, i) => {
                    const r = reviews[p.id] ?? 'open'
                    return (
                      <li key={p.id}>
                        <Card
                          title={`Passage ${i + 1}`}
                          level={4}
                          meta={`Page ${p.page} · ${p.where}`}
                          status={
                            r === 'accepted'
                              ? status('positive', 'Accepted')
                              : r === 'flagged'
                                ? status('caution', 'Flagged')
                                : status('neutral', 'To check')
                          }
                          tags={
                            <>
                              {status(...p.match)}
                              <Chip family="blue">{p.relation}</Chip>
                            </>
                          }
                          actions={
                            r === 'open' ? (
                              <>
                                <Button
                                  variant="secondary"
                                  onClick={() =>
                                    setReviews({
                                      ...reviews,
                                      [p.id]: 'accepted',
                                    })
                                  }
                                >
                                  Accept
                                </Button>
                                <Button
                                  variant="secondary"
                                  onClick={() =>
                                    setReviews({
                                      ...reviews,
                                      [p.id]: 'flagged',
                                    })
                                  }
                                >
                                  Flag
                                </Button>
                              </>
                            ) : (
                              <Button
                                variant="text"
                                onClick={() =>
                                  setReviews({ ...reviews, [p.id]: 'open' })
                                }
                              >
                                Undo
                              </Button>
                            )
                          }
                        >
                          <blockquote className="cd-quote">
                            “{p.quote}”
                          </blockquote>
                          <DescriptionList
                            items={[
                              { label: 'Found by', value: p.foundBy },
                              { label: 'Relation', value: p.relation },
                            ]}
                          />
                        </Card>
                      </li>
                    )
                  })}
                </ul>
              </Named>
            )}
          </div>
        </div>
      </section>
      <details className="cd-judge">
        <summary>What to judge</summary>
        <ul>
          <li>
            Each passage shows two chips that are both states: how well it was
            found (“Exact quote”) and where QC stands (“To check”). Is that
            clear, or should one of them move into the text?
          </li>
          <li>
            “Supports” is a plain Chip (a tag), while “Approximate” is a
            StatusChip (a state with a tone). Can you tell them apart? Should
            you be able to?
          </li>
          <li>
            Switch to “Colour dot only”, the pattern some apps use now. How much
            do you lose?
          </li>
          <li>
            The task cards are links, yet “Assign to me” inside them still works
            on its own. Does clicking anywhere on a card feel right?
          </li>
          <li>
            Gold for caution is new: today’s tints have no amber. Is it readable
            in dark mode too?
          </li>
        </ul>
      </details>
    </XrayContext.Provider>
  )
}

function Rules() {
  const tone = (t: StatusTone, w: string) => (
    <StatusChip tone={t}>{w}</StatusChip>
  )
  return (
    <div className="cd-rules-wrap">
      <table className="cd-rules">
        <caption>One Card, three behaviours</caption>
        <thead>
          <tr>
            <th scope="col"></th>
            <th scope="col">Use it when</th>
            <th scope="col">What you click</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Plain</th>
            <td>Grouping one thing’s content and its actions</td>
            <td>Only its buttons</td>
          </tr>
          <tr>
            <th scope="row">Link mode</th>
            <td>A list of things you open, one card each</td>
            <td>Anywhere on it; its buttons still work</td>
          </tr>
          <tr>
            <th scope="row">Collapsible</th>
            <td>Detail most people skip (replaces DisclosureCard)</td>
            <td>Its title, which folds it</td>
          </tr>
          <tr>
            <th scope="row">ChoiceCards</th>
            <td>Picking one of several (sketch 3); not a Card</td>
            <td>The card picks it</td>
          </tr>
        </tbody>
      </table>
      <table className="cd-rules">
        <caption>StatusChip: a tone means the same thing everywhere</caption>
        <thead>
          <tr>
            <th scope="col">Tone</th>
            <th scope="col">Means</th>
            <th scope="col">For example</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Positive</th>
            <td>Done, good, as expected</td>
            <td>
              {tone('positive', 'Approved')} {tone('positive', 'Exact quote')}
            </td>
          </tr>
          <tr>
            <th scope="row">Progress</th>
            <td>Under way</td>
            <td>{tone('progress', 'In review')}</td>
          </tr>
          <tr>
            <th scope="row">Caution</th>
            <td>Usable, but look again</td>
            <td>
              {tone('caution', 'Needs changes')}{' '}
              {tone('caution', 'Approximate')}
            </td>
          </tr>
          <tr>
            <th scope="row">Problem</th>
            <td>Blocked or wrong; someone must act</td>
            <td>{tone('problem', 'Not found')}</td>
          </tr>
          <tr>
            <th scope="row">Neutral</th>
            <td>No judgement yet</td>
            <td>{tone('neutral', 'Not started')}</td>
          </tr>
          <tr>
            <th scope="row">Chip (not a state)</th>
            <td>A tag or count; carries no tone</td>
            <td>
              <Chip family="grey">3 passages</Chip>{' '}
              <Chip family="blue">Supports</Chip>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}
