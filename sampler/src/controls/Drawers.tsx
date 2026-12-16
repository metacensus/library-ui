import { useState } from 'react'
import { Button, DescriptionList, Drawer } from '@metacensus/library-ui'

const PERSON = [
  { label: 'Name', value: 'Ada Lovelace' },
  { label: 'Role', value: 'Analyst' },
  { label: 'Region', value: 'North' },
]

const CASES = [
  { name: 'end, titled', props: { title: 'Person' } },
  { name: 'start, titled', props: { side: 'start', title: 'Filters' } },
  { name: 'label alone', props: { label: 'Named by its label' } },
  { name: 'closeLabel', props: { title: 'Another close', closeLabel: 'Done' } },
  {
    name: 'sized by className',
    props: { title: 'Wide', className: 'sampler-wide' },
  },
] as const

export default function Drawers() {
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
        <Drawer
          key={name}
          {...props}
          open={opened === name}
          onClose={() => {
            setOpened(null)
            setCloses((n) => n + 1)
          }}
        >
          <DescriptionList items={PERSON} />
          <p>
            Escape or the close button closes it; the page beside it stays
            usable.
          </p>
        </Drawer>
      ))}
    </div>
  )
}
