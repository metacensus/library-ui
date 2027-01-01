import {
  Button,
  ChatMessage,
  ChatPane,
  ChevronRightIcon,
  Combobox,
  CommentThread,
  DataTable,
  Field,
  IconButton,
  Label,
  LoadingState,
  PersonMark,
  PinIcon,
  SearchInput,
  StatusLine,
  ToastProvider,
  useShownBusy,
  useToast,
  type DataTableColumn,
  type PersonActor,
  type ThreadComment,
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
        <Button
          variant="secondary"
          iconEnd={<ChevronRightIcon />}
          aria-busy={busy || undefined}
        >
          Next
        </Button>
        <IconButton
          icon={<PinIcon />}
          label="Pin"
          aria-busy={busy || undefined}
        />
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
  { key: 'year', header: 'Year', numeric: { useGrouping: false } },
  { key: 'country', header: 'Country' },
]

/** A refresh over the rows it has, or a first load with none. */
export function Tables() {
  const [busy, wait] = useWait()
  const [first, setFirst] = useState(false)
  return (
    <div className="stack">
      <Waits
        onWait={(ms) => {
          setFirst(false)
          wait(ms)
        }}
      />
      <div className="row">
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
      <DataTable
        label="Papers"
        rows={first && busy ? [] : PAPERS}
        rowKey={(p) => p.id}
        columns={COLUMNS}
        loading={busy}
      />
    </div>
  )
}

/** A table whose rows a server filters, each keystroke taking the wait last
 *  chosen. */
export function ServedTable() {
  const [ms, setMs] = useState(SLOW)
  const [busy, wait] = useWait()
  const [filter, setFilter] = useState('')
  const [shown, setShown] = useState(PAPERS)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <div className="stack">
      <Waits onWait={setMs} />
      <p>Each keystroke's rows take {ms}ms.</p>
      <DataTable
        label="Served papers"
        rows={shown}
        rowKey={(p) => p.id}
        columns={COLUMNS}
        total={shown.length}
        loading={busy}
        filter={filter}
        onFilterChange={(next) => {
          setFilter(next)
          wait(ms)
          clearTimeout(timer.current)
          timer.current = setTimeout(
            () =>
              setShown(
                PAPERS.filter((p) =>
                  p.title.toLowerCase().includes(next.trim().toLowerCase()),
                ),
              ),
            ms,
          )
        }}
      />
    </div>
  )
}

const ADA: PersonActor = { kind: 'person', name: 'Ada' }

/** Settles after `ms`, having done `then`. */
const after = (ms: number, then: () => void) =>
  new Promise<void>((resolve) =>
    setTimeout(() => {
      then()
      resolve()
    }, ms),
  )

/** A thread whose next reply, resolve or reopen takes the wait last chosen. */
export function Replies() {
  const [ms, setMs] = useState(QUICK)
  const [resolved, setResolved] = useState(false)
  const [comments, setComments] = useState<ThreadComment[]>([
    {
      id: '1',
      author: { kind: 'person', name: 'B. Sample' },
      at: '2026-12-02T09:05:00Z',
      body: 'Table 2 on page 4 gives 46% for carriers.',
    },
  ])
  return (
    <div className="stack">
      <Waits onWait={setMs} />
      <p>The next reply takes {ms}ms.</p>
      <CommentThread
        about="The dose, 46%"
        level={3}
        comments={comments}
        me={ADA}
        resolved={resolved ? { by: ADA, at: new Date() } : undefined}
        onResolve={() => after(ms, () => setResolved(true))}
        onReopen={() => after(ms, () => setResolved(false))}
        onReply={(body) =>
          new Promise<void>((resolve) =>
            setTimeout(() => {
              setComments((c) => [
                ...c,
                { id: `${c.length + 1}`, author: ADA, at: new Date(), body },
              ])
              resolve()
            }, ms),
          )
        }
      />
    </div>
  )
}

function Saves() {
  const toast = useToast()
  return (
    <Waits
      onWait={(ms) =>
        void toast.promise(new Promise((resolve) => setTimeout(resolve, ms)), {
          busy: 'Saving the protocol',
          done: 'Protocol saved',
          failed: 'Not saved',
        })
      }
    />
  )
}

/** A save that takes the wait chosen, raised as `toast.promise`. */
export function Toasts() {
  return (
    <ToastProvider>
      <Saves />
    </ToastProvider>
  )
}

const TOPICS = [
  'Dosing',
  'Non-response',
  'Sampling frames',
  'Weighting',
  'Wave design',
].map((name) => ({ name }))

/** A search and a lookup whose results take the wait last chosen after each
 *  keystroke. */
export function Searches() {
  const [ms, setMs] = useState(QUICK)
  const [filtering, filter] = useWait()
  const [busy, wait] = useWait()
  const [text, setText] = useState('')
  // The options of the last search answered, which stay while the next loads.
  const [matches, setMatches] = useState(TOPICS)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <div className="stack">
      <Waits onWait={setMs} />
      <p>Each keystroke's results take {ms}ms.</p>
      <SearchInput
        label="Filter topics"
        pending={filtering}
        onChange={() => filter(ms)}
      />
      <Field>
        <Label>Topic</Label>
        <Combobox
          items={matches}
          itemKey={(t) => t.name}
          itemLabel={(t) => t.name}
          filter={false}
          loading={busy}
          inputValue={text}
          onInputChange={(next) => {
            setText(next)
            wait(ms)
            clearTimeout(timer.current)
            timer.current = setTimeout(
              () =>
                setMatches(
                  TOPICS.filter((t) =>
                    t.name.toLowerCase().includes(next.trim().toLowerCase()),
                  ),
                ),
              ms,
            )
          }}
        />
      </Field>
    </div>
  )
}

/** An agent whose reply takes the wait chosen. */
export function Working() {
  const [busy, wait] = useWait()
  const [said, setSaid] = useState<string[]>([])
  return (
    <div className="stack">
      <Waits
        onWait={(ms) => {
          setSaid((s) => [...s, `Asked, answered in ${ms}ms.`])
          wait(ms)
        }}
      />
      <div className="feel-chat">
        <ChatPane
          title="Agent"
          working={busy ? 'Agent is reading your message' : undefined}
          onSend={() => wait(SLOW)}
        >
          <ChatMessage from="agent">
            Which outcome should I extract?
          </ChatMessage>
          {said.map((line, i) => (
            <ChatMessage key={i} from="member">
              {line}
            </ChatMessage>
          ))}
        </ChatPane>
      </div>
    </div>
  )
}

// A photo in named colours, the sampler's own picture.
const PHOTO = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="rebeccapurple"/><circle cx="24" cy="19" r="8" fill="white"/><path d="M8 48c0-18 32-18 32 0z" fill="white"/></svg>',
)}`

/** Marks mounted on a press, so each photo loads again. */
export function Photos() {
  const [round, setRound] = useState(0)
  return (
    <div className="stack">
      <div className="row">
        <Button
          variant="secondary"
          size="compact"
          onClick={() => setRound((n) => n + 1)}
        >
          Load the photos
        </Button>
      </div>
      {round > 0 && (
        <div key={round} className="row">
          <PersonMark
            name="Casey Sample"
            image={`${PHOTO}#${round}`}
            size="large"
          />
          <PersonMark
            name="Failing Photo"
            image={`data:image/png,${round}`}
            size="large"
          />
        </div>
      )}
    </div>
  )
}
