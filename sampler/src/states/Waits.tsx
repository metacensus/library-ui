import {
  Button,
  DataTable,
  LoadingState,
  StatusLine,
  useShownBusy,
  type DataTableColumn,
} from '@metacensus/library-ui'
import { useEffect, useRef, useState } from 'react'

const QUICK = 150
const SLOW = 1500

/** `busy` for `ms` from each call. */
function useWait() {
  const [busy, setBusy] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const wait = (ms: number) => {
    clearTimeout(timer.current)
    setBusy(true)
    timer.current = setTimeout(() => setBusy(false), ms)
  }
  return [busy, wait] as const
}

function Waits({ onWait }: { onWait: (ms: number) => void }) {
  return (
    <div className="row">
      <Button variant="secondary" size="compact" onClick={() => onWait(QUICK)}>
        Wait {QUICK}ms
      </Button>
      <Button variant="secondary" size="compact" onClick={() => onWait(400)}>
        Wait 400ms
      </Button>
      <Button variant="secondary" size="compact" onClick={() => onWait(SLOW)}>
        Wait {SLOW / 1000}s
      </Button>
    </div>
  )
}

/** The hook's two values over one wait. */
export function ShownBusy() {
  const [busy, wait] = useWait()
  const shown = useShownBusy(busy)
  return (
    <div className="stack">
      <Waits onWait={wait} />
      <p>
        busy: <code>{String(busy)}</code>, shown: <code>{String(shown)}</code>
      </p>
      <div className="feel-bar" data-on={shown || undefined} />
    </div>
  )
}

export function BusyButtons() {
  const [busy, wait] = useWait()
  return (
    <div className="stack">
      <Waits onWait={wait} />
      <div className="row">
        <Button aria-busy={busy || undefined}>Save the protocol</Button>
        <Button variant="secondary" aria-busy={busy || undefined}>
          Sign
        </Button>
        <Button size="compact" aria-busy={busy || undefined}>
          Vote
        </Button>
      </div>
    </div>
  )
}

export function Loads() {
  const [busy, wait] = useWait()
  return (
    <div className="stack">
      <Waits onWait={wait} />
      <div className="feel-slot">
        {busy ? <LoadingState label="Loading papers" /> : <p>Twelve papers.</p>}
      </div>
    </div>
  )
}

export function Lines() {
  const [busy, wait] = useWait()
  const [sent, setSent] = useState(false)
  return (
    <div className="stack">
      <Waits
        onWait={(ms) => {
          setSent(true)
          wait(ms)
        }}
      />
      <StatusLine state={busy ? 'busy' : sent ? 'done' : 'idle'}>
        {busy ? 'Sending your reply' : sent ? 'Reply sent' : 'You reply as Ada'}
      </StatusLine>
    </div>
  )
}

type Paper = { id: string; title: string; year: number; country: string }

const PAPERS: Paper[] = [
  { id: 'p1', title: 'Wave one of the register', year: 2019, country: 'Chile' },
  {
    id: 'p2',
    title: 'Follow-up of non-response',
    year: 2020,
    country: 'Ghana',
  },
  {
    id: 'p3',
    title: 'Weights to census margins',
    year: 2021,
    country: 'Japan',
  },
  { id: 'p4', title: 'Second-wave frame reuse', year: 2022, country: 'Peru' },
]

const COLUMNS: DataTableColumn<Paper>[] = [
  { key: 'title', header: 'Title' },
  { key: 'year', header: 'Year' },
  { key: 'country', header: 'Country' },
]

/** `before` draws what the table drew until it kept its rows: the rows gone
 *  and three bars in their place, at once. */
export function Tables({ before = false }: { before?: boolean }) {
  const [busy, wait] = useWait()
  const [first, setFirst] = useState(false)
  const rows = first && busy ? [] : PAPERS
  return (
    <div className="stack">
      <div className="row">
        <Button
          variant="secondary"
          size="compact"
          onClick={() => {
            setFirst(false)
            wait(SLOW)
          }}
        >
          Refresh
        </Button>
        <Button
          variant="secondary"
          size="compact"
          onClick={() => {
            setFirst(true)
            wait(SLOW)
          }}
        >
          First load
        </Button>
      </div>
      {before ? (
        <DataTable
          label="Papers, before"
          rows={busy ? [] : PAPERS}
          rowKey={(p) => p.id}
          columns={COLUMNS}
          empty={<LoadingState />}
        />
      ) : (
        <DataTable
          label="Papers"
          rows={rows}
          rowKey={(p) => p.id}
          columns={COLUMNS}
          loading={busy}
        />
      )}
    </div>
  )
}
