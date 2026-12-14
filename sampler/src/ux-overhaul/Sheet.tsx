import { Card, Chip, DescriptionList, StatusChip } from '@metacensus/library-ui'
import type { ReactNode } from 'react'
import {
  CHAPTERS,
  FINDINGS,
  GROUPS,
  MET,
  NOT_APPLIED,
  ruleHref,
  type Finding,
  type Group,
  type Rule,
} from './findings'

/** The findings' text, its `**bold**` and `` `code` `` drawn. */
function Marked({ text }: { text: string }) {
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

const RuleLink = ({ rule }: { rule: Rule }) => (
  <a href={ruleHref(rule)}>
    {CHAPTERS[rule.chapter]}: {rule.says}
  </a>
)

const IMPACT = { high: 'purple', medium: 'blue', low: 'grey' } as const

function Outcome({ outcome }: Pick<Finding, 'outcome'>) {
  if (!outcome) return <StatusChip tone="neutral">Open</StatusChip>
  return outcome.disposition === 'changed' ? (
    <StatusChip tone="positive">Changed</StatusChip>
  ) : (
    <StatusChip tone="caution">Not taken</StatusChip>
  )
}

function FindingCard({ finding: f }: { finding: Finding }) {
  const facts: { label: ReactNode; value: ReactNode }[] = [
    { label: 'Rule', value: <RuleLink rule={f.rule} /> },
    { label: 'Where', value: f.where.join(', ') },
    {
      label: 'See it',
      value: (
        <span className="ux-see">
          {f.see.map((path) => (
            <a key={path} href={path}>
              {path}
            </a>
          ))}
        </span>
      ),
    },
  ]
  const sheet: { label: ReactNode; value: ReactNode }[] = [
    { label: 'Now', value: <Marked text={f.now} /> },
    { label: 'Change', value: <Marked text={f.change} /> },
    ...(f.outcome?.disposition === 'not taken'
      ? [{ label: 'Why not', value: f.outcome.reason }]
      : []),
    ...(f.pr ? [{ label: 'Pull request', value: `#${f.pr}` }] : []),
    ...(f.before ? [{ label: 'Before', value: f.before }] : []),
    ...(f.after ? [{ label: 'After', value: f.after }] : []),
    ...(f.keep ? [{ label: 'Keep or revert', value: f.keep }] : []),
  ]
  return (
    <Card
      level={3}
      title={`${f.id} ${f.title}`}
      status={<Outcome outcome={f.outcome} />}
      tags={
        <>
          <Chip family={IMPACT[f.impact]}>{f.impact} impact</Chip>
          <Chip family={f.api === 'breaking' ? 'red' : 'grey'}>
            API: {f.api}
          </Chip>
        </>
      }
    >
      <DescriptionList items={facts} />
      <DescriptionList items={sheet} className="ux-narrative" />
    </Card>
  )
}

/** The review sheet: every group's findings, then what is met and what is
 *  not applied. */
export default function Sheet() {
  const groups = Object.entries(FINDINGS) as [Group, Finding[]][]
  return (
    <>
      <nav aria-label="Groups">
        <ul className="ux-groups">
          {groups.map(([key, findings]) => (
            <li key={key}>
              <a href={`#${key}`}>
                {key} {GROUPS[key].name}
              </a>{' '}
              ({findings.length})
            </li>
          ))}
        </ul>
      </nav>
      {groups.map(([key, findings]) => (
        <section key={key} aria-labelledby={key}>
          <h2 id={key}>
            {key} {GROUPS[key].name}
          </h2>
          <p className="ux-holds">{GROUPS[key].holds}</p>
          <ol className="ux-findings">
            {findings.map((finding) => (
              <li key={finding.id} id={finding.id}>
                <FindingCard finding={finding} />
              </li>
            ))}
          </ol>
        </section>
      ))}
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
