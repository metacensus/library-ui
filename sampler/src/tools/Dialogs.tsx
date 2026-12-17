import { useState } from 'react'
import {
  Button,
  Dialog,
  Field,
  Input,
  Label,
  type DialogLevel,
} from '@metacensus/library-ui'

const CASES = [
  { name: 'title', props: { title: 'A titled dialog' } },
  { name: 'label alone', props: { label: 'Named by its label' } },
  {
    name: 'closeLabel',
    props: { title: 'Another close', closeLabel: 'Done' },
  },
  {
    name: 'closeControl false',
    props: { title: 'No close button', closeControl: false },
  },
  {
    name: 'backdropClose false',
    props: { title: 'Backdrop does nothing', backdropClose: false },
  },
  {
    name: 'sized by className',
    props: { title: 'Narrow', className: 'sampler-narrow' },
  },
] as const

export default function Dialogs() {
  const [opened, setOpened] = useState<string | null>(null)
  const [closes, setCloses] = useState(0)
  return (
    <div>
      <div className="row">
        {CASES.map(({ name }) => (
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
      {CASES.map(({ name, props }) => (
        <Dialog
          key={name}
          {...props}
          open={opened === name}
          onClose={() => {
            setOpened(null)
            setCloses((n) => n + 1)
          }}
        >
          <p>Escape or a press on the backdrop closes it.</p>
        </Dialog>
      ))}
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
