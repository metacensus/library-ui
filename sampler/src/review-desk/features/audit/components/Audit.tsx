import { Button, PageHeader } from '@metacensus/library-ui'
import { AuditLayout } from '@metacensus/library-ui/pdf'
import { useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi, useLinkProps } from '@tanstack/react-router'
import { link, useTopicTrail } from '../../../link'
import Missing from '../../../Missing'
import Screen from '../../../Screen'
import { reportQuery } from '../../report/data/report'
import './Audit.css'

const route = getRouteApi('/topics/$topic/audit')

/** A topic's report claim by claim, each against the places its extractors
 *  read in the paper, which opens beside the cards, or in a drawer where the
 *  screen is narrow. */
export default function Audit() {
  const { topic: id } = route.useParams()
  const trail = useTopicTrail(id)
  const report = link(
    useLinkProps({ to: '/topics/$topic/report', params: { topic: id } }),
  )
  const { data } = useSuspenseQuery(reportQuery(id))
  if (!data) return <Missing />
  return (
    <Screen id="audit">
      <PageHeader
        breadcrumb={[
          ...trail(data.topic.title),
          { ...report, label: 'Report' },
        ]}
        title="Audit"
        description={`The claims of the report on ${data.topic.title}, each against where it was read.`}
        secondaryActions={
          <Button variant="secondary" {...report.linkProps} href={report.href}>
            Read the report
          </Button>
        }
      />
      <AuditLayout
        evidence={data.evidence}
        label="Claims"
        level={2}
        storageKey={`review-desk-audit-${id}`}
        className="review-desk-audit"
      />
    </Screen>
  )
}
