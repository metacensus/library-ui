import { Button, PageHeader } from '@metacensus/library-ui'
import { AuditLayout, configurePdf } from '@metacensus/library-ui/pdf'
import { useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useHref } from '../../../href'
import Missing from '../../../Missing'
import Screen from '../../../Screen'
import { reportQuery } from '../../report/data/report'
import './Audit.css'

configurePdf({ assets: '/pdf-assets/' })

const route = getRouteApi('/topics/$topic/audit')

/** A topic's report claim by claim, each against the places its extractors
 *  read in the paper, which opens beside the cards, or in a Drawer where the
 *  screen is narrow. */
export default function Audit() {
  const { topic: id } = route.useParams()
  const href = useHref()
  // Its loader has the report first.
  const { data } = useSuspenseQuery(reportQuery(id))
  if (!data) return <Missing />
  return (
    <Screen id="audit">
      <PageHeader
        breadcrumb={[
          { href: href({ to: '/topics' }), label: 'Topics' },
          {
            href: href({ to: '/topics/$topic', params: { topic: id } }),
            label: data.topic.title,
          },
        ]}
        title="Audit"
        description={`The claims of the report on ${data.topic.title}, each against where it was read.`}
        actions={
          <Button
            variant="secondary"
            href={href({ to: '/topics/$topic/report', params: { topic: id } })}
          >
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
