import { useMemo, useState } from 'react'
import {
  Button,
  Card,
  ChatBlock,
  Checklist,
  Chip,
  Choice,
  CloseIcon,
  Combobox,
  ContributorCard,
  DataTable,
  Disclosure,
  EntityRef,
  Footer,
  Header,
  IconButton,
  Menu,
  Nav,
  PageHeader,
  PinIcon,
  Prose,
  SearchInput,
  SourceRef,
  Tabs,
  Tree,
} from '@metacensus/library-ui'
import { sampleEvidence } from '../evidence/sample'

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

const CRUMBS = [
  { href: '#press', label: 'Studies' },
  { href: '#press', label: 'Wave 3' },
  { href: '#press', label: 'Topic' },
]
const STEPS = [{ label: 'Cite the paper', href: '#press', done: false }]
type Row = { id: string }
const ROWS: Row[] = [{ id: 'Wave 3' }]
const COLUMNS = [
  {
    key: 'id',
    header: 'Survey',
    render: (row: Row) => <a href="#press">{row.id}</a>,
  },
]
const WAVES: Row[] = [{ id: 'Wave 1' }, { id: 'Wave 2' }]
const WAVE_COLUMNS = [{ key: 'id', header: 'Wave', sortable: true }]

type Node = { id: string; children?: Node[] }
const NODES: Node[] = [
  { id: 'garden', children: [{ id: 'beds' }, { id: 'tools' }] },
  { id: 'kitchen' },
]

/** One set of every control a press changes. The page shows it twice, the
 *  first under `press-before`; `name` keeps the two radio groups and chat
 *  blocks apart. A Purple ground sets nothing of its own: an inverse Button
 *  draws its ring in its fill. */
export default function Press({ name }: { name: string }) {
  const [terms, setTerms] = useState(TERMS)
  const evidence = useMemo(sampleEvidence, [])
  const run = `${name}-run`
  return (
    <div className="press-set">
      <Header homeHref="#press" />
      <div className="press-narrow">
        <PageHeader title="Topic" breadcrumb={CRUMBS} />
      </div>
      <div className="row">
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="text">Text</Button>
        <Button danger>Danger</Button>
        <Button disabled>Disabled</Button>
        <IconButton icon={<CloseIcon />} label="Dismiss" variant="text" />
        <IconButton icon={<PinIcon />} label="Pinned" pressed />
        <Button variant="secondary" aria-pressed>
          Bold
        </Button>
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
      <Choice label="Pick one" name={`${name}-pick`} options={ONLY} />
      <Combobox
        aria-label={`Topic ${name}`}
        placeholder="Pick a term"
        items={TERMS}
        itemKey={(term) => term}
        itemLabel={(term) => term}
      />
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
      <Tabs
        label={`Pages ${name}`}
        links={[
          { href: '#press', label: 'Overview', current: true },
          { href: '#press', label: 'Methods' },
        ]}
      />
      <Tabs
        label={`Views ${name}`}
        panels={[
          { value: 'table', label: 'Table', panel: <p>The table view.</p> },
          { value: 'chart', label: 'Chart', panel: <p>The chart view.</p> },
        ]}
      />
      <Prose>
        <p>
          A <a href="#press">link in text</a>, a task,{' '}
          <EntityRef href="#press" kind="Task">
            Clean the data
          </EntityRef>
          , and a place in the paper,{' '}
          <SourceRef evidence={evidence} subject="value-cohort">
            1,284 patients
          </SourceRef>
          .
        </p>
      </Prose>
      <div className="row">
        <Button badges={['user-signature']} badgesHref="#press">
          Record value
        </Button>
      </div>
      <Disclosure label="More options">
        <p>Inside the fold.</p>
      </Disclosure>
      <Card title="Wave 3 household survey" level={3} collapsible>
        <p>The card's body.</p>
      </Card>
      <Card title="Wave 4 household survey" level={3} href="#press">
        <p>A linked card.</p>
      </Card>
      <div className="row">
        <Button
          variant="secondary"
          onClick={() => document.getElementById(run)?.focus()}
        >
          Show the run
        </Button>
      </div>
      <ChatBlock edge="agent" title="Run 1" id={run} label={`Run 1 ${name}`}>
        <p>Read 42 papers.</p>
      </ChatBlock>
      <DataTable
        label={`Surveys ${name}`}
        rows={ROWS}
        columns={COLUMNS}
        rowKey={(row) => row.id}
      />
      <DataTable
        label={`Waves ${name}`}
        rows={WAVES}
        columns={WAVE_COLUMNS}
        rowKey={(row) => row.id}
        onOpen={() => {}}
        detail={(row) => <p>The detail of {row.id}.</p>}
      />
      <Checklist items={STEPS} label={`Steps ${name}`} />
      <ContributorCard name="Ada Sample" href="#press" level={3} />
      <div className="press-ground">
        <Button variant="inverse">Inverse</Button>
      </div>
      <Footer homeHref="#press">
        <a href="#press">Terms</a>
      </Footer>
    </div>
  )
}
