import { useState } from 'react'
import { EmptyState, SearchInput, Tree } from '@metacensus/library-ui'

type File = { path: string; children?: File[] }

const FILES: File[] = [
  {
    path: 'garden',
    children: [
      {
        path: 'garden/beds',
        children: [
          { path: 'garden/beds/tomatoes' },
          { path: 'garden/beds/beans' },
        ],
      },
      { path: 'garden/tools', children: [{ path: 'garden/tools/spade' }] },
      { path: 'garden/compost', children: [] },
    ],
  },
  {
    path: 'kitchen',
    children: [{ path: 'kitchen/pantry' }, { path: 'kitchen/recipes' }],
  },
  { path: 'attic' },
]

const name = (file: File) => file.path.split('/').at(-1)!

/** A file tree of links, open to the page it is on. */
export function Files({ density }: { density?: 'comfortable' | 'compact' }) {
  return (
    <Tree
      label="Documents"
      density={density}
      nodes={FILES}
      nodeKey={(f) => f.path}
      nodeLabel={name}
      nodeChildren={(f) => f.children}
      nodeLink={(f) => ({ href: `#${f.path}` })}
      defaultExpanded={['garden', 'garden/beds']}
      current="garden/beds/tomatoes"
    />
  )
}

type Study = { id: string; name: string; papers: number; parts?: Study[] }

// Made up: no real studies.
const STUDIES: Study[] = [
  {
    id: 'housing',
    name: 'Housing panel',
    papers: 14,
    parts: [
      {
        id: 'housing-1',
        name: 'Wave 1',
        papers: 9,
        parts: [
          { id: 'housing-1-rent', name: 'Rent burden', papers: 6 },
          { id: 'housing-1-moves', name: 'Moves', papers: 3 },
        ],
      },
      { id: 'housing-2', name: 'Wave 2', papers: 5, parts: [] },
    ],
  },
  {
    id: 'water',
    name: 'Water access survey',
    papers: 7,
    parts: [{ id: 'water-1', name: 'Wave 1', papers: 7 }],
  },
  { id: 'transit', name: 'Transit diary', papers: 0 },
]

const papers = (n: number) => `${n} paper${n === 1 ? '' : 's'}`

/** A study tree whose rows draw a count, with one study selected. */
export function Studies() {
  const [selected, setSelected] = useState<string | null>('housing-1')
  const chosen = (list: Study[]): Study | undefined =>
    list
      .map((s) => (s.id === selected ? s : chosen(s.parts ?? [])))
      .find(Boolean)
  return (
    <>
      <Tree
        label="Studies"
        nodes={STUDIES}
        nodeKey={(s) => s.id}
        nodeLabel={(s) => `${s.name}, ${papers(s.papers)}`}
        nodeChildren={(s) => s.parts}
        renderNode={(s) => (
          <>
            {s.name}
            <span className="tree-count">{s.papers}</span>
          </>
        )}
        defaultExpanded={['housing']}
        selected={selected}
        onSelectionChange={setSelected}
      />
      <p className="note">Selected: {chosen(STUDIES)?.name ?? 'none'}</p>
    </>
  )
}

type Topic = { name: string; under?: Topic[] }

const TOPICS: Topic[] = [
  {
    name: 'Health',
    under: [
      {
        name: 'Clinics',
        under: [{ name: 'Wait times' }, { name: 'Staffing' }],
      },
      { name: 'Vaccination' },
    ],
  },
  {
    name: 'Transport',
    under: [{ name: 'Buses' }, { name: 'Cycling', under: [{ name: 'Lanes' }] }],
  },
  { name: 'Water', under: [{ name: 'Wells' }, { name: 'Wait times at taps' }] },
]

const matches = (t: Topic, text: string) => t.name.toLowerCase().includes(text)

/** The branches down to each topic whose name contains `text`. */
const holding = (list: Topic[], text: string): string[] =>
  list.flatMap((t) => {
    const inner = holding(t.under ?? [], text)
    const opens =
      inner.length > 0 || (t.under ?? []).some((u) => matches(u, text))
    return opens ? [t.name, ...inner] : []
  })

/** Expansion controlled by a filter: typing opens every branch down to each
 *  topic it matches, and a branch still opens and closes by hand. */
export function Filtered() {
  const [filter, setFilter] = useState('')
  const [expanded, setExpanded] = useState<string[]>([])
  return (
    <>
      <SearchInput
        label="Open topics matching"
        value={filter}
        onChange={(text) => {
          setFilter(text)
          setExpanded(text ? holding(TOPICS, text.toLowerCase()) : [])
        }}
      />
      <Tree
        label="Topics"
        nodes={TOPICS}
        nodeKey={(t) => t.name}
        nodeLabel={(t) => t.name}
        nodeChildren={(t) => t.under}
        expanded={expanded}
        onExpandedChange={setExpanded}
      />
    </>
  )
}

const FIELDS = ['Participants', 'Odds ratio', '95% CI, lower', '95% CI, upper']

/** One level of leaves, which select. */
export function OneLevel() {
  const [selected, setSelected] = useState<string | null>(null)
  return (
    <Tree
      label="Fields"
      nodes={FIELDS}
      nodeKey={(f) => f}
      nodeLabel={(f) => f}
      nodeChildren={() => undefined}
      selected={selected}
      onSelectionChange={setSelected}
    />
  )
}

/** A tree with no nodes renders nothing, so the page around it says why. */
export function Documents({ files = [] }: { files?: File[] }) {
  return files.length ? (
    <Tree
      label="Documents"
      nodes={files}
      nodeKey={(f) => f.path}
      nodeLabel={name}
      nodeChildren={(f) => f.children}
    />
  ) : (
    <EmptyState title="No documents">Nothing has been written yet.</EmptyState>
  )
}
