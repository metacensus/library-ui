import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import {
  Button,
  Chip,
  ConfirmDialog,
  DataTable,
  Dialog,
  Menu,
  Notice,
  StatusLine,
  ToggleGroup,
  useToast,
  type DataTableColumn,
} from '@metacensus/library-ui'
import { ResponsesByCountry } from './ResponsesByCountry'
import type { Sample, Survey } from './sample'

/** Each of the section's links, by the route's second part. */
export const FILTERS = { '': 'All', fielding: 'Fielding', closed: 'Closed' }
export type Filter = keyof typeof FILTERS

export const STATUS_FAMILY = {
  Draft: 'grey',
  Fielding: 'blue',
  Closed: 'purple',
} as const

const LICENCES = ['CC BY 4.0', 'CC0 1.0', 'ODbL 1.0']

const ACTIONS = [
  { id: 'open', label: 'Open' },
  { id: 'duplicate', label: 'Duplicate' },
  { id: 'archive', label: 'Archive' },
] as const

export default function Surveys({
  sample,
  setSample,
  filter,
  pageSize,
  setPageSize,
}: {
  sample?: Sample
  setSample: Dispatch<SetStateAction<Sample | undefined>>
  filter: Filter
  pageSize: number
  setPageSize: (size: number) => void
}) {
  const [archiving, setArchiving] = useState<Survey>()
  const toast = useToast()
  const [closing, setClosing] = useState<Survey>()
  const [closedId, setClosedId] = useState('')
  const [done, setDone] = useState('')
  const [licences, setLicences] = useState<string[]>([])
  const rows = (sample?.surveys ?? [])
    .filter((s) => !filter || s.status === FILTERS[filter])
    .filter((s) => licences.length === 0 || licences.includes(s.licence))
  // Set when the step takes its row out of the list, so its focus has nowhere.
  const [orphaned, setOrphaned] = useState(false)
  useEffect(() => {
    if (!orphaned) return
    document.querySelector<HTMLElement>('#surveys-heading')?.focus()
    setOrphaned(false)
  }, [orphaned])
  const change = (to: (surveys: Survey[]) => Survey[]) =>
    setSample((s) => s && { ...s, surveys: to(s.surveys) })

  const act = (survey: Survey, action: (typeof ACTIONS)[number]['id']) => {
    if (action === 'open') location.hash = `#/surveys/${survey.id}`
    if (action === 'archive') setArchiving(survey)
    if (action === 'duplicate') {
      change((surveys) => {
        const last = Math.max(...surveys.map((s) => Number(s.id.slice(2))))
        const copy: Survey = {
          ...survey,
          id: `s-${last + 1}`,
          name: `${survey.name} (copy)`,
          status: 'Draft',
        }
        return surveys.flatMap((s) => (s === survey ? [s, copy] : [s]))
      })
      toast.show({
        title: 'Survey duplicated',
        body: `${survey.name} (copy) is a draft.`,
        tone: 'done',
      })
    }
  }
  const archive = (survey: Survey) => {
    change((surveys) => surveys.filter((s) => s !== survey))
    setArchiving(undefined)
    toast.show({
      title: 'Survey archived',
      body: `${survey.name} left the list.`,
      tone: 'done',
    })
  }

  const close = (survey: Survey) => {
    change((surveys) =>
      surveys.map((s) => (s === survey ? { ...s, status: 'Closed' } : s)),
    )
    setClosing(undefined)
    setClosedId(survey.id)
    setOrphaned(
      (filter !== '' && FILTERS[filter] !== 'Closed') ||
        (licences.length > 0 && !licences.includes(survey.licence)),
    )
    setDone(`${survey.name} is closed.`)
  }

  const columns: DataTableColumn<Survey>[] = [
    {
      key: 'name',
      header: 'Name',
      sortable: true,
      render: (s) => <a href={`#/surveys/${s.id}`}>{s.name}</a>,
    },
    { key: 'country', header: 'Country', sortable: true },
    { key: 'year', header: 'Year', sortable: true },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (s) => <Chip family={STATUS_FAMILY[s.status]}>{s.status}</Chip>,
    },
    {
      key: 'responses',
      header: 'Responses',
      sortable: true,
      render: (s) => s.responses.toLocaleString('en'),
    },
    { key: 'licence', header: 'Licence', hidden: true },
    {
      key: 'actions',
      header: 'Actions',
      render: (s) => (
        <div className="app-actions">
          {(s.status === 'Fielding' || s.id === closedId) && (
            <Button
              variant="secondary"
              aria-label={`Close ${s.name}`}
              aria-disabled={s.status === 'Closed'}
              onClick={() => s.status !== 'Closed' && setClosing(s)}
            >
              Close
            </Button>
          )}
          {(s.status === 'Fielding' || s.id === closedId) && (
            <StatusLine
              id={`closed-${s.id}`}
              tabIndex={-1}
              state={s.id === closedId ? 'done' : 'idle'}
            >
              {s.id === closedId
                ? 'Closed. It collects no more.'
                : 'Fielding. It collects responses.'}
            </StatusLine>
          )}
          <Menu
            trigger="Actions"
            label={`Actions for ${s.name}`}
            variant="text"
            items={[...ACTIONS]}
            onAction={(action) => act(s, action)}
          />
        </div>
      ),
    },
  ]

  return (
    <>
      <h1 id="surveys-heading" tabIndex={-1}>
        Surveys
      </h1>
      {done && <Notice tone="success">{done}</Notice>}
      <ToggleGroup
        label="Licence"
        options={LICENCES.map((value) => ({ value, label: value }))}
        value={licences}
        onChange={setLicences}
      />
      <DataTable
        label="Surveys"
        rows={rows}
        columns={columns}
        rowKey={(s) => s.id}
        loading={!sample}
        empty="No surveys here."
        pageSize={pageSize}
        onPageSizeChange={setPageSize}
      />
      {sample && <ResponsesByCountry surveys={rows} />}
      <ConfirmDialog
        open={closing !== undefined}
        title="Close this survey?"
        confirmLabel="Close survey"
        danger
        onConfirm={() => close(closing!)}
        onCancel={() => setClosing(undefined)}
      >
        <p>
          {closing?.name} stops collecting responses and cannot be reopened.
          This is a sample, so a reload brings it back.
        </p>
      </ConfirmDialog>
      <Dialog
        title="Archive this survey?"
        open={archiving !== undefined}
        onClose={() => setArchiving(undefined)}
      >
        <p>
          {archiving?.name} leaves the list. This is a sample, so a reload
          brings it back.
        </p>
        <div className="app-actions">
          <Button variant="secondary" onClick={() => setArchiving(undefined)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => archive(archiving!)}>
            Archive
          </Button>
        </div>
      </Dialog>
    </>
  )
}
