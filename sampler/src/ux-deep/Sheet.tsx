import {
  Card,
  Checkbox,
  Chip,
  DescriptionList,
  Field,
  Label,
  Select,
} from '@metacensus/library-ui'
import { useState, type ReactNode } from 'react'
import { Marked, RuleLink } from '../ux-overhaul/Sheet'
import { CHANGES, TASKS, issueHref, type Entry } from './changes'

/** A DescriptionList's items, without the rows that have no value. */
const rows = (items: [string, ReactNode][]) =>
  items.filter(([, value]) => value).map(([label, value]) => ({ label, value }))

const TaskLink = ({ task }: Pick<Entry, 'task'>) => (
  <a href={issueHref(task.issue)}>
    #{task.issue} {task.name}
  </a>
)

const Lines = ({ children }: { children: ReactNode[] }) => (
  <ul className="ux-lines">
    {children.map((child, i) => (
      <li key={i}>{child}</li>
    ))}
  </ul>
)

/** One side of the change: its text, and its screenshot where it has one. */
function Side({
  name,
  text,
  shot,
}: {
  name: string
  text: string
  shot?: string
}) {
  return (
    <section className="ux-side" aria-label={name}>
      <h4>{name}</h4>
      <p>
        <Marked text={text} />
      </p>
      {shot && (
        <a className="ux-shot" href={`/ux-deep/${shot}`}>
          <img
            src={`/ux-deep/${shot}`}
            alt={`${name}, as captured`}
            loading="lazy"
          />
        </a>
      )}
    </section>
  )
}

function ChangeCard({ change: c }: { change: Entry }) {
  return (
    <Card
      level={3}
      title={c.title}
      tags={
        <>
          <Chip family="grey">
            #{c.task.issue} {c.task.name}
          </Chip>
          <Chip
            family={c.reach >= 4 ? 'purple' : c.reach >= 2 ? 'blue' : 'grey'}
          >
            Reach {c.reach} of 5
          </Chip>
          {c.breaks.length > 0 && (
            <Chip family="red">
              {c.breaks.length} API {c.breaks.length === 1 ? 'break' : 'breaks'}
            </Chip>
          )}
        </>
      }
    >
      <DescriptionList
        items={rows([
          [
            'Rules',
            <Lines>
              {c.rules.map((rule) => (
                <RuleLink key={`${rule.chapter}#${rule.anchor}`} rule={rule} />
              ))}
            </Lines>,
          ],
          [
            'See it',
            <span className="ux-links">
              {c.where.map((path) => (
                <a key={path} href={path}>
                  {path}
                </a>
              ))}
            </span>,
          ],
          [
            'Goes past',
            c.firstPass?.length && (
              <span className="ux-links">
                {c.firstPass.map((id) => (
                  <a key={id} href={`/ux-overhaul/#${id}`}>
                    {id}
                  </a>
                ))}
              </span>
            ),
          ],
          ['Task', <TaskLink task={c.task} />],
        ])}
      />
      <div className="ux-pair">
        <Side name="Before" text={c.before} shot={c.shots?.before} />
        <Side name="After" text={c.after} shot={c.shots?.after} />
      </div>
      <DescriptionList
        className="ux-stack"
        items={rows([
          [
            'API breaks',
            c.breaks.length > 0 && (
              <Lines>
                {c.breaks.map((line) => (
                  <Marked key={line} text={line} />
                ))}
              </Lines>
            ),
          ],
          ['Keep or revert', <Marked text={c.keep} />],
        ])}
      />
    </Card>
  )
}

const ALL = 'all'

const counted = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`

/** The sheet: a filter by Task and a breaks-only toggle, every change in the
 *  sheet's order, then every API break by Task. */
export default function Sheet() {
  const [issue, setIssue] = useState(ALL)
  const [breaksOnly, setBreaksOnly] = useState(false)
  const ofTask = CHANGES.filter(
    ({ task }) => issue === ALL || String(task.issue) === issue,
  )
  const shown = ofTask.filter(({ breaks }) => !breaksOnly || breaks.length)
  const breaking = TASKS.filter(
    (task) => issue === ALL || String(task.issue) === issue,
  )
    .map((task) => ({
      task,
      changes: ofTask.filter(
        (c) => c.task.issue === task.issue && c.breaks.length,
      ),
    }))
    .filter(({ changes }) => changes.length)

  return (
    <>
      <div className="ux-filters">
        <Field>
          <Label>Task</Label>
          <Select value={issue} onChange={(e) => setIssue(e.target.value)}>
            <option value={ALL}>
              Every Task ({counted(CHANGES.length, 'change')})
            </option>
            {TASKS.map((task) => (
              <option key={task.issue} value={task.issue}>
                #{task.issue} {task.name} ({task.changes.length})
              </option>
            ))}
          </Select>
        </Field>
        <Checkbox
          label="Breaks only"
          checked={breaksOnly}
          onChange={(e) => setBreaksOnly(e.target.checked)}
        />
      </div>
      <nav aria-label="On this page">
        <ul className="ux-toc">
          <li>
            <a href="#changes">Changes</a> ({shown.length})
          </li>
          <li>
            <a href="#api-breaks">API breaks</a> (
            {breaking.reduce(
              (n, { changes }) =>
                n + changes.reduce((m, c) => m + c.breaks.length, 0),
              0,
            )}
            )
          </li>
        </ul>
      </nav>
      <section aria-labelledby="changes">
        <h2 id="changes">Changes</h2>
        <p className="ux-holds" aria-live="polite">
          {shown.length === CHANGES.length
            ? `${counted(CHANGES.length, 'change')} from ${counted(TASKS.length, 'Task')}`
            : `${shown.length} of ${counted(CHANGES.length, 'change')}`}
          , most seen by a consuming app first.
        </p>
        <ol className="ux-cards">
          {shown.map((change) => (
            <li key={change.id} id={change.id}>
              <ChangeCard change={change} />
            </li>
          ))}
        </ol>
      </section>
      <section aria-labelledby="api-breaks">
        <h2 id="api-breaks">API breaks</h2>
        {breaking.length ? (
          breaking.map(({ task, changes }) => (
            <section key={task.issue} aria-labelledby={`breaks-${task.issue}`}>
              <h3 id={`breaks-${task.issue}`}>
                <TaskLink task={task} />
              </h3>
              <ul className="ux-list">
                {changes.flatMap((c) =>
                  c.breaks.map((line) => (
                    <li key={`${c.id}:${line}`}>
                      <Marked text={line} /> (<a href={`#${c.id}`}>{c.title}</a>
                      )
                    </li>
                  )),
                )}
              </ul>
            </section>
          ))
        ) : (
          <p className="ux-holds">
            {issue === ALL
              ? 'No change breaks the public API.'
              : 'No change of this Task breaks the public API.'}
          </p>
        )}
      </section>
    </>
  )
}
