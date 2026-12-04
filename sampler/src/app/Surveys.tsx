import { useState, type Dispatch, type SetStateAction } from 'react'
import {
  Button,
  Chip,
  DataTable,
  Dialog,
  Menu,
  Notice,
  ToggleGroup,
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
  const [done, setDone] = useState('')
  const [licences, setLicences] = useState<string[]>([])
  const rows = (sample?.surveys ?? [])
    .filter((s) => !filter || s.status === FILTERS[filter])
    .filter((s) => licences.length === 0 || licences.includes(s.licence))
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
      setDone(`${survey.name} is duplicated, as a draft.`)
    }
  }
  const archive = (survey: Survey) => {
    change((surveys) => surveys.filter((s) => s !== survey))
    setArchiving(undefined)
    setDone(`${survey.name} is archived.`)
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
        <Menu
          trigger="Actions"
          label={`Actions for ${s.name}`}
          variant="text"
          items={[...ACTIONS]}
          onAction={(action) => act(s, action)}
        />
      ),
    },
  ]

  return (
    <>
      <h1>Surveys</h1>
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
