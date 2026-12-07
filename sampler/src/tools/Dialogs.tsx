import { useState } from 'react'
import { Button, Dialog } from '@metacensus/library-ui'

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
