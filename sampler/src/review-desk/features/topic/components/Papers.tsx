import {
  Button,
  counted,
  DataTable,
  Meter,
  StatusChip,
  type DataTableColumn,
} from '@metacensus/library-ui'
import { useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { useRouted } from '../../../link'
import Screen from '../../../Screen'
import { papersQuery, type PaperRow } from '../data/papers'

const route = getRouteApi('/topics/$topic')

const fieldsOf = (n: number, of: number) => `${n} of ${of} fields`

/** A topic's papers, each with how far it is read, by anyone and by the
 *  person, its open disagreements, and the step that opens it. */
export default function Papers() {
  const params = route.useParams()
  const navigate = route.useNavigate()
  const routed = useRouted()
  const { data } = useSuspenseQuery(papersQuery(params.topic))
  if (!data) return null
  const open = (paper: string) =>
    ({
      to: '/topics/$topic/papers/$paper',
      params: { ...params, paper },
    }) as const

  const columns: DataTableColumn<PaperRow>[] = [
    {
      key: 'cite',
      header: 'Paper',
      sortable: true,
      render: (p) => (
        <Link {...open(p.id)} title={p.title}>
          {p.cite}
        </Link>
      ),
    },
    { key: 'year', header: 'Year', sortable: true, hideBelow: 36 },
    {
      key: 'read',
      header: 'Read',
      description: 'The protocol’s fields read from the paper, by anyone',
      sortable: true,
      render: (p) => (
        <Meter
          aria-label={`Fields read in ${p.cite}`}
          value={p.read}
          max={p.fields}
          valueText={fieldsOf(p.read, p.fields)}
        />
      ),
    },
    {
      key: 'yours',
      header: 'Yours',
      description: 'The protocol’s fields you have read from the paper',
      sortable: true,
      hideBelow: 44,
      render: (p) => fieldsOf(p.yours, p.fields),
    },
    {
      key: 'disagreements',
      header: 'Disagreements',
      sortable: true,
      numeric: true,
      render: (p) =>
        p.disagreements > 0 ? (
          <StatusChip tone="caution">
            {counted(p.disagreements, 'open')}
          </StatusChip>
        ) : (
          0
        ),
    },
    {
      key: 'action',
      header: 'Step',
      value: () => '',
      render: (p) => {
        if (!p.pdf) return 'No PDF'
        const to = routed(open(p.id))
        return (
          <Button
            variant="secondary"
            size="compact"
            {...to.linkProps}
            href={to.href}
            aria-label={`${data.extracting ? 'Extract from' : 'Open'} ${p.cite}`}
          >
            {data.extracting ? 'Extract' : 'Open'}
          </Button>
        )
      },
    },
  ]

  return (
    <Screen id="papers">
      <DataTable
        label="Papers"
        filterLabel="Filter papers"
        countLabel={(shown, total) =>
          shown === total
            ? counted(total, 'paper')
            : `${shown} of ${counted(total, 'paper')}`
        }
        rows={data.papers}
        columns={columns}
        rowKey={(p) => p.id}
        onOpen={(p) => void navigate(open(p.id))}
      />
    </Screen>
  )
}
