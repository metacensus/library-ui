import {
  Button,
  CheckIcon,
  CiteThisPage,
  ConfirmDialog,
  Notice,
  PageHeader,
  Prose,
  SourceRef,
  StatusChip,
  StatusLine,
  Stepper,
  StickyBar,
  formatBibtex,
  formatRis,
  type Citation,
} from '@metacensus/library-ui'
import { ReadingLayout } from '@metacensus/library-ui/pdf'
import { useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi, Link, useLinkProps } from '@tanstack/react-router'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { link, useTopicTrail } from '../../../link'
import Missing from '../../../Missing'
import Screen from '../../../Screen'
import { STAGES, type Person } from '../../../server/model'
import { meQuery } from '../../../server/people'
import { Held, publish } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'
import { reportQuery, type Report as ReportData } from '../data/report'
import './Report.css'

const route = getRouteApi('/topics/$topic/report')

const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium' })

/** 'Ada Example' as a citation prints it, 'Example, Ada'. */
const surname = ({ name }: Person) => {
  const at = name.lastIndexOf(' ')
  return at < 0 ? name : `${name.slice(at + 1)}, ${name.slice(0, at)}`
}

const download = (text: string) =>
  `data:text/plain;charset=utf-8,${encodeURIComponent(text)}`

/** Why the report cannot be published yet: the disagreements that hold it,
 *  each linked to its paper, or the stage it waits to leave. */
function Hold({ report }: { report: ReportData }) {
  const { topic, open, stage } = report
  if (open.length) {
    return (
      <Notice tone="caution" title="This report cannot be published">
        <p>
          {open.length === 1
            ? 'A disagreement is unresolved:'
            : `${open.length} disagreements are unresolved:`}
        </p>
        <ul>
          {open.map((d) => (
            <li key={d.id}>
              <Link
                to="/topics/$topic/papers/$paper"
                params={{ topic: topic.id, paper: d.paper }}
              >
                {d.name}
              </Link>
              : read as {d.reads}.
            </li>
          ))}
        </ul>
      </Notice>
    )
  }
  return (
    <Notice tone="info">
      The report can be published once the topic is signed off; it is{' '}
      {STAGES[stage].label.toLowerCase()}.
    </Notice>
  )
}

/** The end of the work: what was just published, by whom, and where to go
 *  next. It takes focus as it arrives. */
function Published({
  report,
  me,
  panel,
}: {
  report: ReportData
  me: Person['id']
  panel: RefObject<HTMLElement | null>
}) {
  const { published, findings, values, votes } = report
  const work = link(useLinkProps({ to: '/work' }))
  if (!published) return null
  const cite = () => {
    const opener = document.querySelector<HTMLButtonElement>(
      '.mc-cite button[aria-expanded]',
    )
    opener?.scrollIntoView({ block: 'nearest' })
    if (opener?.getAttribute('aria-expanded') !== 'true') opener?.click()
  }
  return (
    <section
      ref={panel}
      role="status"
      tabIndex={-1}
      aria-labelledby="report-published"
      className="review-desk-published"
    >
      <span className="review-desk-published-check mc-grow" data-entering>
        <CheckIcon />
      </span>
      <h2 id="report-published">Published</h2>
      <p className="review-desk-published-facts">
        Published by {published.by === me ? 'you' : published.name} on{' '}
        {date.format(new Date(published.at))} · {findings.length} papers ·{' '}
        {values} values · vote {votes.for}–{votes.against}–{votes.abstain}
      </p>
      <div className="review-desk-published-actions">
        <Button {...work.linkProps} href={work.href}>
          Back to your work
        </Button>
        <Button variant="secondary" onClick={cite}>
          Cite this report
        </Button>
      </div>
    </section>
  )
}

/** The bar a ready report is published from, which says the write's state
 *  and, where it failed, retries it. */
function Ready({
  publishing,
  onPublish,
  onRetry,
}: {
  publishing: { isPending: boolean; error: Error | null }
  onPublish: () => void
  onRetry: () => void
}) {
  const failed = publishing.error !== null && !publishing.isPending
  return (
    <StickyBar
      side="bottom"
      className="review-desk-publish-bar"
      action={<Button onClick={onPublish}>Publish the report</Button>}
      actionStatus={
        (publishing.isPending || failed) && (
          <StatusLine
            state={publishing.isPending ? 'busy' : 'failed'}
            fix={
              // A refusal is mended where it names, not by trying again.
              !(publishing.error instanceof Held) && (
                <Button variant="text" onClick={onRetry}>
                  Try again
                </Button>
              )
            }
          >
            {publishing.isPending
              ? 'Publishing'
              : publishing.error instanceof Held
                ? publishing.error.message
                : 'The report did not publish.'}
          </StatusLine>
        )
      }
    >
      <p>Every value is settled and the topic is signed off.</p>
    </StickyBar>
  )
}

export default function Report() {
  const { topic: id } = route.useParams()
  const trail = useTopicTrail(id)
  const audit = link(
    useLinkProps({ to: '/topics/$topic/audit', params: { topic: id } }),
  )
  const { data } = useSuspenseQuery(reportQuery(id))
  const { data: me } = useSuspenseQuery(meQuery)
  const publishing = useWrite((db) =>
    publish(db, id, { by: db.me, at: new Date().toISOString() }),
  )
  const [asking, setAsking] = useState(false)
  // Each ask a fresh dialog, kept mounted so its exit plays.
  const [asks, setAsks] = useState(0)
  // Published since the screen opened, the end shows as its moment; from
  // before, as a notice.
  const [opened] = useState(() => new Date().toISOString())
  const now = (data?.published?.at ?? '') >= opened
  const panel = useRef<HTMLElement>(null)
  // Once the dialog has gone and the page under it is no longer inert, the
  // completion panel takes focus.
  useEffect(() => {
    if (now && !asking) panel.current?.focus()
  }, [now, asking])
  if (!data) return <Missing />
  const { topic, stage, evidence, votes, protocol, findings, published } = data
  const ready = !published && !data.open.length && stage === 'signed-off'
  // A failure closes the dialog before it settles, so the dialog never says
  // it published; the bar says the failure and retries it.
  const take = () =>
    publishing.mutateAsync().catch((error: unknown) => {
      setAsking(false)
      throw error
    })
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
        breadcrumb={trail(topic.title)}
        title="Report"
        status={
          <StatusChip tone={STAGES[stage].tone}>
            {STAGES[stage].label}
          </StatusChip>
        }
        secondaryActions={
          <Button variant="secondary" {...audit.linkProps} href={audit.href}>
            Audit the claims
          </Button>
        }
      />
      <Stepper
        label="Stage"
        steps={Object.values(STAGES).map((s) => s.label)}
        current={
          published
            ? Object.keys(STAGES).length
            : Object.keys(STAGES).indexOf(stage)
        }
      />
      {published ? (
        now ? (
          // It arrives as the dialog leaves, so the end is seen.
          !asking && <Published report={data} me={me.id} panel={panel} />
        ) : (
          <Notice tone="positive">
            Published by {published.name} on{' '}
            {date.format(new Date(published.at))}
          </Notice>
        )
      ) : (
        !ready && <Hold report={data} />
      )}
      <ReadingLayout evidence={evidence}>
        <Prose as="article">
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
        </Prose>
      </ReadingLayout>
      {ready && (
        <Ready
          publishing={publishing}
          onPublish={() => {
            setAsks((n) => n + 1)
            setAsking(true)
          }}
          onRetry={() => publishing.mutate()}
        />
      )}
      {asks > 0 && (
        <ConfirmDialog
          key={asks}
          open={asking}
          title={`Publish “${topic.title}”?`}
          confirmLabel="Publish the report"
          pendingLabel="Publishing"
          doneLabel="Published"
          onClose={() => setAsking(false)}
          onConfirm={take}
        >
          It is published in your name and cannot be unpublished.
        </ConfirmDialog>
      )}
      <CiteThisPage
        citation={citation}
        risHref={download(formatRis(citation))}
        bibHref={download(formatBibtex(citation))}
      />
    </Screen>
  )
}
