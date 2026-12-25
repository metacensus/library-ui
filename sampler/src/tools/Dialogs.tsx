import { useState, type ComponentProps, type ReactNode } from 'react'
import {
  Button,
  DescriptionList,
  Dialog,
  Field,
  FormActions,
  Input,
  Label,
  SubmitButton,
  type DialogLevel,
} from '@metacensus/library-ui'

type Props = Partial<ComponentProps<typeof Dialog>>

/** A row of buttons, each opening its own Dialog, and a count of `onClose`. */
function Openers({
  cases,
  children,
}: {
  cases: readonly { name: string; props: Props }[]
  children: ReactNode
}) {
  const [opened, setOpened] = useState<string | null>(null)
  const [closes, setCloses] = useState(0)
  return (
    <div>
      <div className="row">
        {cases.map(({ name }) => (
          <Button
            key={name}
            variant="secondary"
            onClick={() => setOpened(name)}
          >
            {name}
          </Button>
        ))}
      </div>
      <p className="note">onClose calls: {closes}</p>
      {cases.map(({ name, props }) => (
        <Dialog
          key={name}
          title={name}
          {...(props as object)}
          open={opened === name}
          onClose={() => {
            setOpened(null)
            setCloses((n) => n + 1)
          }}
        >
          {children}
        </Dialog>
      ))}
    </div>
  )
}

const CASES = [
  {
    name: 'title and description',
    props: {
      title: 'Rename the topic',
      description: 'Everyone on the topic sees the new name.',
    },
  },
  {
    name: 'label alone',
    props: { title: undefined, label: 'Named by its label' },
  },
  { name: 'closeLabel', props: { title: 'Another close', closeLabel: 'Done' } },
  {
    name: 'closeControl false',
    props: { title: 'No close button', closeControl: false },
  },
  {
    name: 'backdropClose false',
    props: { title: 'Backdrop does nothing', backdropClose: false },
  },
] as const

export default function Dialogs() {
  return (
    <Openers cases={CASES}>
      <p>Escape or a press on the backdrop closes it.</p>
    </Openers>
  )
}

const SIZES = [
  { name: 'small', props: { size: 'small' } },
  { name: 'medium', props: { size: 'medium' } },
  { name: 'large', props: { size: 'large' } },
] as const

/** Each size: below 36rem of viewport each is a sheet from the bottom. */
export function Sizes() {
  return (
    <Openers cases={SIZES}>
      <p>
        Its widest is its size. Below 36rem of viewport it rises from the bottom
        as a sheet, full width.
      </p>
    </Openers>
  )
}

const PERSON = [
  { label: 'Name', value: 'Ada Lovelace' },
  { label: 'Role', value: 'Analyst' },
  { label: 'Region', value: 'North' },
]

const SIDES = [
  { name: 'end', props: { side: 'end', title: 'Person' } },
  { name: 'start', props: { side: 'start', title: 'Filters' } },
  { name: 'end, large', props: { side: 'end', size: 'large', title: 'Wide' } },
] as const

/** Against an edge: full height, sliding in from its side. */
export function Sides() {
  return (
    <Openers cases={SIDES}>
      <DescriptionList items={PERSON} />
      <p>Escape, the close control or a press on the backdrop closes it.</p>
    </Openers>
  )
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** A dialog that is a form: Enter in the field submits; while it saves
 *  nothing closes it; once saved, it says so and closes. A name of "fail"
 *  fails. */
export function Submit({ side }: { side?: 'start' | 'end' }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('Jane Doe')
  const dialog = {
    title: 'Edit the name',
    description: 'Type “fail” to see a failure.',
    open,
    onClose: () => setOpen(false),
    onSubmit: async (_: unknown, data: FormData) => {
      await wait(1200)
      const next = String(data.get('name'))
      if (next === 'fail') throw new Error('The name was not saved.')
      setName(next)
    },
    footer: (
      <FormActions
        action={
          <SubmitButton pendingLabel="Saving" doneLabel="Saved">
            Save the name
          </SubmitButton>
        }
        secondaryActions={
          <Button variant="text" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        }
      />
    ),
    children: (
      <Field>
        <Label>Name</Label>
        <Input name="name" defaultValue={name} required />
      </Field>
    ),
  }
  return (
    <div>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Edit the name
      </Button>
      <p className="note">name: {name}</p>
      {side ? <Dialog {...dialog} side={side} /> : <Dialog {...dialog} />}
    </div>
  )
}

/** A long body that scrolls alone, its footer's hairline showing while more
 *  is below. */
export function Long() {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Open
      </Button>
      <Dialog
        title="Terms of the panel"
        open={open}
        onClose={() => setOpen(false)}
        footer={
          <FormActions
            action={<Button onClick={() => setOpen(false)}>Accept</Button>}
          />
        }
      >
        {Array.from({ length: 12 }, (_, i) => (
          <p key={i}>
            Clause {i + 1}. Each panelist answers in their own words, and may
            leave the panel at any time without giving a reason.
          </p>
        ))}
      </Dialog>
    </div>
  )
}

export function Busy() {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const save = () => {
    if (busy) return
    setBusy(true)
    setTimeout(() => setBusy(false), 2000)
  }
  return (
    <div>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Open
      </Button>
      <Dialog
        title="Save the record"
        open={open}
        busy={busy}
        onClose={() => setOpen(false)}
      >
        <p>While Save runs, nothing closes this.</p>
        <Button onClick={save} aria-disabled={busy || undefined}>
          Save
        </Button>
      </Dialog>
    </div>
  )
}

export function Edges() {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Open
      </Button>
      <Dialog title="Edit the name" open={open} onClose={() => setOpen(false)}>
        <Field>
          <Label>Name</Label>
          <Input defaultValue="Jane Doe" />
        </Field>
        <Button onClick={() => setOpen(false)}>Save</Button>
      </Dialog>
    </div>
  )
}

export function Levels() {
  const [open, setOpen] = useState(false)
  const [levels, setLevels] = useState<DialogLevel[]>([])
  const push = (title: string) =>
    setLevels((l) => [
      ...l,
      {
        title,
        content: (
          <Button variant="secondary" onClick={() => push(`${title} detail`)}>
            Go deeper
          </Button>
        ),
      },
    ])
  return (
    <div>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Open
      </Button>
      <Dialog
        title="Report"
        open={open}
        levels={levels}
        onBack={(depth) => setLevels((l) => l.slice(0, depth))}
        onClose={() => {
          setOpen(false)
          setLevels([])
        }}
      >
        <Button variant="secondary" onClick={() => push('Note')}>
          Open the note
        </Button>
      </Dialog>
    </div>
  )
}

export function PageRooted() {
  const [levels, setLevels] = useState<DialogLevel[]>([])
  const open = levels.length > 0
  return (
    <div>
      <Button
        variant="secondary"
        onClick={() =>
          setLevels([
            {
              title: 'Note',
              content: <p>A focus mode opened from the page.</p>,
            },
          ])
        }
      >
        Open
      </Button>
      <Dialog
        page="Report"
        open={open}
        levels={levels}
        onBack={(depth) => setLevels((l) => l.slice(0, depth))}
        onClose={() => setLevels([])}
      />
    </div>
  )
}
