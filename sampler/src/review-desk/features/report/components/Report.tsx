import {
  Button,
  CiteThisPage,
  Notice,
  PageHeader,
  SourceRef,
  StatusChip,
  formatBibtex,
  formatRis,
  type Citation,
} from '@metacensus/library-ui'
import { ReadingLayout } from '@metacensus/library-ui/pdf'
import { useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useHref, useTopicTrail } from '../../../href'
import Missing from '../../../Missing'
import Screen from '../../../Screen'
import { STAGES, type Person } from '../../../server/model'
import { Held, publish } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'
import { reportQuery, type Report as ReportData } from '../data/report'

const route = getRouteApi('/topics/$topic/report')

const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium' })

/** 'Ada Example' as a citation prints it, 'Example, Ada'. */
const surname = ({ name }: Person) => {
  const at = name.lastIndexOf(' ')
  return at < 0 ? name : `${name.slice(at + 1)}, ${name.slice(0, at)}`
}

const download = (text: string) =>
  `data:text/plain;charset=utf-8,${encodeURIComponent(text)}`

function Publishing({ report }: { report: ReportData }) {
  const href = useHref()
  const { topic, open, published, stage } = report
  const publishing = useWrite((db) =>
    publish(db, topic.id, { by: db.me, at: new Date().toISOString() }),
  )
  if (published) {
    return (
      <Notice tone="success" title="Published">
        {published.name} published this report on{' '}
        {date.format(new Date(published.at))}.
      </Notice>
    )
  }
  if (open.length) {
    return (
      <Notice title="This report cannot be published">
        <p>
          {open.length === 1
            ? 'A disagreement is unresolved:'
            : `${open.length} disagreements are unresolved:`}
        </p>
        <ul>
          {open.map((d) => (
            <li key={d.id}>
              <a
                href={href({
                  to: '/topics/$topic/papers/$paper',
                  params: { topic: topic.id, paper: d.paper },
                })}
              >
                {d.name}
              </a>
              : read as {d.reads}.
            </li>
          ))}
        </ul>
      </Notice>
    )
  }
  if (stage !== 'signed-off') {
    return (
      <Notice tone="info" title="Not ready to publish">
        A report can be published once its topic is signed off; this one is{' '}
        {STAGES[stage].label.toLowerCase()}.
      </Notice>
    )
  }
  return (
    <Notice tone="info" title="Ready to publish">
      <p>
        Every value is settled and the topic is signed off. Publishing marks the
        topic published.
      </p>
      {publishing.error && (
        <p role="alert">
          {publishing.error instanceof Held
            ? publishing.error.message
            : 'The report did not publish. Try again.'}
        </p>
      )}
      <Button
        disabled={publishing.isPending}
        onClick={() => publishing.mutate()}
      >
        {publishing.isPending ? 'Publishing' : 'Publish the report'}
      </Button>
    </Notice>
  )
}

export default function Report() {
  const { topic: id } = route.useParams()
  const href = useHref()
  const trail = useTopicTrail()
  const { data } = useSuspenseQuery(reportQuery(id))
  if (!data) return <Missing />
  const { topic, stage, evidence, votes, protocol, findings } = data
  const citation: Citation = {
    title: `${topic.title}: the report`,
    authors: data.authors.map(surname),
    date: (data.published?.at ?? data.at).slice(0, 10),
    publisher: 'Review desk',
    url: window.location.href,
  }
  const notes = new Map<string, number>()
  for (const { claims } of findings) {
    for (const claim of claims) {
      if (claim.cites) notes.set(claim.id, notes.size + 1)
    }
  }
  return (
    <Screen id="report">
      <PageHeader
        breadcrumb={trail(topic)}
        title="Report"
        status={
          <StatusChip tone={STAGES[stage].tone}>
            {STAGES[stage].label}
          </StatusChip>
        }
        actions={
          <Button
            variant="secondary"
            href={href({ to: '/topics/$topic/audit', params: { topic: id } })}
          >
            Audit the claims
          </Button>
        }
      />
      <Publishing report={data} />
      <ReadingLayout evidence={evidence}>
        <article className="review-desk-report">
          <h2>The question</h2>
          <p>{topic.question}</p>
          <h2>The motion</h2>
          <p>
            {topic.motion} Votes: {votes.for} for, {votes.against} against,{' '}
            {votes.abstain} abstained.
          </p>
          <h2>What the papers found</h2>
          {findings.map(({ paper, claims }) => (
            <section
              key={paper.id}
              aria-labelledby={`report-paper-${paper.id}`}
            >
              <h3 id={`report-paper-${paper.id}`}>{paper.title}</h3>
              {claims.length ? (
                <p>
                  {claims.map((claim) => {
                    const note = notes.get(claim.id)
                    return (
                      <span key={claim.id}>
                        {claim.text}
                        {note && (
                          <SourceRef
                            evidence={evidence}
                            subject={claim.id}
                            look="note"
                            label={`Note ${note}`}
                          >
                            {String(note)}
                          </SourceRef>
                        )}{' '}
                      </span>
                    )
                  })}
                </p>
              ) : (
                <p>Nothing has been extracted from this paper yet.</p>
              )}
            </section>
          ))}
          {protocol && (
            <>
              <h2>The protocol</h2>
              <p>
                Version {protocol.version}. {protocol.methods}
              </p>
              <ul>
                {protocol.criteria.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </>
          )}
        </article>
      </ReadingLayout>
      <CiteThisPage
        citation={citation}
        risHref={download(formatRis(citation))}
        bibHref={download(formatBibtex(citation))}
      />
    </Screen>
  )
}
