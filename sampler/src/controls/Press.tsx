import { useState } from 'react'
import {
  Button,
  Chip,
  Choice,
  CloseIcon,
  IconButton,
  Menu,
  Nav,
  SearchInput,
  Tree,
} from '@metacensus/library-ui'

const SPAN = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
]
const ONLY = [
  { value: 'mine', label: 'Mine' },
  { value: 'flagged', label: 'Flagged' },
]
const TERMS = ['warfarin', 'apixaban', 'rivaroxaban']
const LINKS = [
  { href: '#press', label: 'Research' },
  { href: '#press', label: 'Blog', current: true },
  { href: '#press', label: 'About' },
]

type Node = { id: string; children?: Node[] }
const NODES: Node[] = [
  { id: 'garden', children: [{ id: 'beds' }, { id: 'tools' }] },
  { id: 'kitchen' },
]

/** One set of every control a press changes. The page shows it twice, the
 *  first under `press-before`; `name` keeps the two radio groups apart. A
 *  Purple ground sets nothing of its own: an inverse Button draws its ring in
 *  its fill. */
export default function Press({ name }: { name: string }) {
  const [terms, setTerms] = useState(TERMS)
  return (
    <div className="press-set">
      <div className="row">
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="text">Text</Button>
        <Button danger>Danger</Button>
        <Button disabled>Disabled</Button>
        <IconButton icon={<CloseIcon />} label="Dismiss" variant="text" />
      </div>
      <div className="row">
        <Choice
          look="pills"
          label="Only show"
          options={ONLY}
          defaultValue={['mine']}
        />
        <Choice
          look="segments"
          label="Span"
          name={`${name}-span`}
          options={SPAN}
          defaultValue="week"
        />
        <Menu trigger="Actions" items={[{ id: 'copy', label: 'Copy' }]} />
      </div>
      <div className="row">
        {terms.map((term) => (
          <Chip
            key={term}
            family="blue"
            removeLabel="Remove term"
            onRemove={() => setTerms(terms.filter((t) => t !== term))}
          >
            {term}
          </Chip>
        ))}
        <Button
          variant="secondary"
          size="compact"
          onClick={() => setTerms(TERMS)}
        >
          Reset terms
        </Button>
      </div>
      <div className="press-strip">
        <input type="range" aria-label={`Level ${name}`} defaultValue={50} />
      </div>
      <SearchInput label="Filter" defaultValue="apixaban" />
      <Tree
        label={`Files ${name}`}
        nodes={NODES}
        nodeKey={(n) => n.id}
        nodeLabel={(n) => n.id}
        nodeChildren={(n) => n.children}
        nodeLink={(n) => ({ href: `#${name}-${n.id}` })}
        defaultExpanded={['garden']}
      />
      <nav className="mc-section-bar" aria-label={`Sections ${name}`}>
        <a href="#press">Methods</a>
        <a href="#press">Results</a>
        <a href="#press">Data</a>
      </nav>
      <Nav links={LINKS} />
      <div className="press-ground">
        <Button variant="inverse">Inverse</Button>
      </div>
    </div>
  )
}
