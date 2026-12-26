import {
  Button,
  Choice,
  counted,
  DataTable,
  EmptyState,
  Meter,
  PageHeader,
  PersonMark,
  StatusChip,
  type DataTableColumn,
} from '@metacensus/library-ui'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import Screen from '../../../Screen'
import { STAGES, type Stage } from '../../../server/model'
import { topicsQuery, type TopicRow } from '../data/topics'
import './Topics.css'

const route = getRouteApi('/topics')

const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium' })

const columns: DataTableColumn<TopicRow>[] = [
  {
    key: 'title',
    header: 'Topic',
    sortable: true,
    render: (t) => (
      <Link to="/topics/$topic" params={{ topic: t.id }}>
        {t.title}
      </Link>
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
  { key: 'next', header: 'Next step', hideBelow: 36 },
  {
    key: 'read',
    header: 'Progress',
    description: 'The protocol’s values read across the topic’s papers',
    sortable: true,
    hideBelow: 44,
    value: (t) => (t.values ? t.read / t.values : 0),
    render: (t) =>
      t.values ? (
        <Meter
          aria-label={`Values read in ${t.title}`}
          value={t.read}
          max={t.values}
          valueText={`${t.read} of ${t.values} values read`}
          className="topics-progress"
        />
      ) : null,
  },
  {
    key: 'lead',
    header: 'Lead',
    sortable: true,
    hideBelow: 52,
    render: (t) => (
      <span className="topics-lead">
        <PersonMark name={t.lead} size="compact" aria-hidden />
        {t.lead}
      </span>
    ),
  },
  {
    key: 'papers',
    header: 'Papers',
    sortable: true,
    numeric: true,
    hideBelow: 56,
  },
  {
    key: 'updated',
    header: 'Updated',
    sortable: true,
    hideBelow: 64,
    render: (t) => date.format(new Date(t.updated)),
  },
]

/** Every topic under review: a search and a stage filter over a table whose
 *  rows open their topic. */
export default function Topics() {
  const { q = '', stage = [] } = route.useSearch()
  const navigate = route.useNavigate()
  const { data, isPending, isError, refetch } = useQuery(topicsQuery)
  const all = data ?? []
  const rows = all.filter((t) => !stage.length || stage.includes(t.stage))
  const narrow = (to: { q?: string; stage?: Stage[] }) =>
    navigate({ search: (s) => ({ ...s, ...to }), replace: true })

  return (
    <Screen id="topics">
      <PageHeader
        title="Topics"
        description="Every topic under review, by stage."
      />
      <DataTable
        label="Topics"
        filterLabel="Filter topics"
        filters={
          <Choice
            look="pills"
            label="Stage"
            options={(Object.keys(STAGES) as Stage[]).map((value) => ({
              value,
              label: STAGES[value].label,
              count: all.filter((t) => t.stage === value).length,
            }))}
            value={stage}
            onChange={(to) => narrow({ stage: to.length ? to : undefined })}
          />
        }
        countLabel={(shown) =>
          shown === all.length
            ? counted(all.length, 'topic')
            : `${shown} of ${counted(all.length, 'topic')}`
        }
        rows={rows}
        columns={columns}
        rowKey={(t) => t.id}
        onOpen={(t) =>
          void navigate({ to: '/topics/$topic', params: { topic: t.id } })
        }
        loading={isPending}
        error={
          isError
            ? data
              ? 'The topics did not refresh.'
              : 'The topics did not load.'
            : undefined
        }
        onRetry={() => void refetch()}
        empty={
          <EmptyState
            title="No topic matches"
            action={
              <Button
                onClick={() => narrow({ q: undefined, stage: undefined })}
              >
                Clear the search
              </Button>
            }
          >
            No topic is at the stages chosen.
          </EmptyState>
        }
        filter={q}
        onFilterChange={(to) => narrow({ q: to || undefined })}
      />
    </Screen>
  )
}
