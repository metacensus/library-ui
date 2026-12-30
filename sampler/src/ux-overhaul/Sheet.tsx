import { Card, Chip, DescriptionList, StatusChip } from '@metacensus/library-ui'
import type { ReactNode } from 'react'
import {
  CHAPTERS,
  FINDINGS,
  GROUPS,
  KNOWN_ISSUES,
  MET,
  NOT_APPLIED,
  PUBLIC_API,
  apiOf,
  groupOf,
  prHref,
  ruleHref,
  type ApiChange,
  type Finding,
  type Rule,
} from './findings'

/** The findings' text, its `**bold**` and `` `code` `` drawn. */
export function Marked({ text }: { text: string }) {
  const code = (part: string) =>
    part
      .split(/(`[^`]+`)/)
      .map((run, i) =>
        run.startsWith('`') ? <code key={i}>{run.slice(1, -1)}</code> : run,
      )
  return text
    .split(/(\*\*[^*]+\*\*)/)
    .map((part, i) =>
      part.startsWith('**') ? (
        <strong key={i}>{code(part.slice(2, -2))}</strong>
      ) : (
        <span key={i}>{code(part)}</span>
      ),
    )
}

export const RuleLink = ({ rule }: { rule: Rule }) => (
  <a href={ruleHref(rule)}>
    {CHAPTERS[rule.chapter]}: {rule.says}
  </a>
)

const PrLinks = ({ prs }: { prs: number[] }) => (
  <span className="ux-links">
    {prs.map((pr) => (
      <a key={pr} href={prHref(pr)}>
        #{pr}
      </a>
    ))}
  </span>
)

const IMPACT = { high: 'purple', medium: 'blue', low: 'grey' } as const

const CHANGE = {
  none: 'grey',
  additive: 'blue',
  'changed default': 'purple',
} as const

/** Why the change stays, and the revert that takes it out. */
function Revert({ finding: { keep, revert } }: { finding: Finding }) {
  const { commits, conflicts } = revert!
  return (
    <>
      {keep && (
        <>
          <Marked text={keep} />{' '}
        </>
      )}
      Revert: <code>git revert {commits.join(' ')}</code>
      {conflicts.length ? (
        <>
          , which stops on later commits’ edits in{' '}
          {conflicts.map((file, i) => (
            <span key={file}>
              {i ? ', ' : ''}
              <code>{file}</code>
            </span>
          ))}
          : keep their side.
        </>
      ) : (
        ', which applies cleanly.'
      )}
    </>
  )
}

function Outcome({ outcome }: Pick<Finding, 'outcome'>) {
  return outcome.disposition === 'changed' ? (
    <StatusChip tone="positive">Changed</StatusChip>
  ) : (
    <StatusChip tone="caution">Not taken</StatusChip>
  )
}

/** A DescriptionList's items, without the rows that have no value. */
const rows = (items: [string, ReactNode][]) =>
  items.filter(([, value]) => value).map(([label, value]) => ({ label, value }))

function FindingCard({ finding: f }: { finding: Finding }) {
  const text = (value?: string) => value && <Marked text={value} />
  return (
    <Card
      level={3}
      title={`${f.id} ${f.title}`}
      status={<Outcome outcome={f.outcome} />}
      tags={
        <>
          <Chip family="grey">{GROUPS[groupOf(f)].name}</Chip>
          <Chip family={IMPACT[f.impact]}>{f.impact} impact</Chip>
          {apiOf(f).map((change) => (
            <Chip key={change} family={CHANGE[change]}>
              API: {change}
            </Chip>
          ))}
        </>
      }
    >
      <DescriptionList
        items={rows([
          ['Rule', <RuleLink rule={f.rule} />],
          ['Where', f.where.join(', ')],
          [
            'See it',
            <span className="ux-links">
              {f.see.map((path) => (
                <a key={path} href={path}>
                  {path}
                </a>
              ))}
            </span>,
          ],
          ['Pull requests', f.pr && <PrLinks prs={f.pr} />],
        ])}
      />
      <DescriptionList
        className="ux-stack"
        items={rows([
          ['Before', text(f.before)],
          ['After', text(f.after)],
          ['Departs from the audit', text(f.departs)],
          [
            'Why not',
            f.outcome.disposition === 'not taken' && f.outcome.reason,
          ],
          ['Keep or revert', f.revert && <Revert finding={f} />],
        ])}
      />
    </Card>
  )
}

function ApiCard({
  component,
  changes,
}: {
  component: string
  changes: ApiChange[]
}) {
  return (
    <Card level={3} title={component}>
      <DescriptionList
        className="ux-stack"
        items={changes.map(({ name, change, what, pr }) => ({
          label: <code>{name}</code>,
          value: (
            <>
              <Chip family={CHANGE[change]}>{change}</Chip>{' '}
              <Marked text={what} /> <PrLinks prs={[pr]} />
            </>
          ),
        }))}
      />
    </Card>
  )
}

/** The public API's changes, by component in the order they first appear. */
const byComponent = () => {
  const groups = new Map<string, ApiChange[]>()
  for (const change of PUBLIC_API)
    groups.set(change.component, [
      ...(groups.get(change.component) ?? []),
      change,
    ])
  return [...groups]
}

/** The review sheet: every change in the sheet's order, the public API they
 *  add or alter, the known issues, then what is met and what is not
 *  applied. */
export default function Sheet() {
  const taken = FINDINGS.filter(
    ({ outcome }) => outcome.disposition === 'changed',
  ).length
  return (
    <>
      <nav aria-label="On this page">
        <ul className="ux-toc">
          <li>
            <a href="#changes">Changes</a> ({FINDINGS.length})
          </li>
          <li>
            <a href="#public-api">Public API</a> ({PUBLIC_API.length})
          </li>
          <li>
            <a href="#known-issues">Known issues</a>
          </li>
          <li>
            <a href="#met">Already met</a>
          </li>
          <li>
            <a href="#not-applied">Not applied here</a>
          </li>
        </ul>
      </nav>
      <section aria-labelledby="changes">
        <h2 id="changes">Changes</h2>
        <p className="ux-holds">
          {taken} of the audit’s {FINDINGS.length} findings changed,{' '}
          {FINDINGS.length - taken} not taken. The library’s changes come first,
          most visible to a consuming app first; the Review desk’s, which no
          consuming app sees, follow.
        </p>
        <ol className="ux-cards">
          {FINDINGS.map((finding) => (
            <li key={finding.id} id={finding.id}>
              <FindingCard finding={finding} />
            </li>
          ))}
        </ol>
      </section>
      <section aria-labelledby="public-api">
        <h2 id="public-api">Public API</h2>
        <p className="ux-holds">
          Each prop, export, token, CSS custom property and class the changes
          add, or whose value or behaviour they change, by component. None is
          removed or renamed.
        </p>
        <ul className="ux-cards">
          {byComponent().map(([component, changes]) => (
            <li key={component}>
              <ApiCard component={component} changes={changes} />
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="known-issues">
        <h2 id="known-issues">Known issues</h2>
        <ul className="ux-list">
          {KNOWN_ISSUES.map((issue, i) => (
            <li key={i}>
              <Marked text={issue} />
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="met">
        <h2 id="met">Already met</h2>
        <ul className="ux-list">
          {MET.map(({ rule, where }, i) => (
            <li key={i}>
              <RuleLink rule={rule} /> <Marked text={where} />
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="not-applied">
        <h2 id="not-applied">Not applied here</h2>
        <ul className="ux-list">
          {NOT_APPLIED.map(({ rule, where, reason }, i) => (
            <li key={i}>
              <RuleLink rule={rule} /> <Marked text={`${where}: ${reason}`} />
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
