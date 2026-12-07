import {
  DataTable,
  ErrorState,
  PageHeader,
  SegmentedControl,
  StatusChip,
  type DataTableColumn,
} from '@metacensus/library-ui'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useHref } from '../../../href'
import Screen from '../../../Screen'
import { STAGES, type Stage } from '../../../server/model'
import { topicsQuery, type TopicRow } from '../data/topics'

const route = getRouteApi('/topics')

const FILTERS = [
  { value: 'all' as const, label: 'All' },
  ...Object.entries(STAGES).map(([value, { label }]) => ({
    value: value as Stage,
    label,
  })),
]

const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium' })

export default function Topics() {
  const { q = '', stage } = route.useSearch()
  const navigate = route.useNavigate()
  const href = useHref()
  const { data, isPending, isError, refetch } = useQuery(topicsQuery)
  const rows = (data ?? []).filter((t) => !stage || t.stage === stage)

  const columns: DataTableColumn<TopicRow>[] = [
    {
      key: 'title',
      header: 'Topic',
      sortable: true,
      render: (t) => (
        <a href={href({ to: '/topics/$topic', params: { topic: t.id } })}>
          {t.title}
        </a>
      ),
    },
    {
      key: 'stage',
      header: 'Stage',
      value: (t) => STAGES[t.stage].label,
      render: (t) => (
        <StatusChip tone={STAGES[t.stage].tone}>
          {STAGES[t.stage].label}
        </StatusChip>
      ),
    },
    { key: 'lead', header: 'Lead', sortable: true },
    { key: 'papers', header: 'Papers', sortable: true },
    {
      key: 'updated',
      header: 'Updated',
      sortable: true,
      render: (t) => date.format(new Date(t.updated)),
    },
  ]

  return (
    <Screen id="topics">
      <PageHeader
        title="Topics"
        description="Find a topic by its words, or narrow the list to one stage."
      />
      {/* Six stages are wider than a phone: the row scrolls, not the page. */}
      <div className="review-desk-stages">
        <SegmentedControl
          label="Stage"
          options={FILTERS}
          value={stage ?? 'all'}
          onChange={(to) =>
            navigate({
              search: (s) => ({ ...s, stage: to === 'all' ? undefined : to }),
            })
          }
        />
      </div>
      {isError && (
        <ErrorState onRetry={() => refetch()}>
          {data
            ? 'The topics did not refresh: these are as they last loaded.'
            : 'The topics did not load.'}
        </ErrorState>
      )}
      {(data || !isError) && (
        <DataTable
          label="Topics"
          rows={rows}
          columns={columns}
          rowKey={(t) => t.id}
          loading={isPending}
          filter={q}
          onFilterChange={(to) =>
            navigate({
              search: (s) => ({ ...s, q: to || undefined }),
              replace: true,
            })
          }
        />
      )}
    </Screen>
  )
}
