import { useState } from 'react'
import { Button, Stagger } from '@metacensus/library-ui'

const PAPERS = [
  'Trial A, 2019',
  'Trial B, 2020',
  'Cohort C, 2021',
  'Trial D, 2022',
  'Registry E, 2023',
  'Trial F, 2024',
]

/** A list that staggers in on mount; Replay mounts it again under a new key. */
export function Replay() {
  const [round, setRound] = useState(0)
  return (
    <div className="stack">
      <Button
        variant="secondary"
        size="compact"
        onClick={() => setRound(round + 1)}
      >
        Replay
      </Button>
      <Stagger as="ul" key={round} className="papers">
        {PAPERS.map((paper) => (
          <li key={paper}>{paper}</li>
        ))}
      </Stagger>
    </div>
  )
}

/** A list in a box, staggering in the first time it scrolls into view. */
export function OnView() {
  return (
    <Stagger as="ul" on="view" className="papers">
      {PAPERS.map((paper) => (
        <li key={paper}>{paper}</li>
      ))}
    </Stagger>
  )
}

/** A settled list: an item added lands at once. */
export function Added() {
  const [papers, setPapers] = useState(PAPERS.slice(0, 3))
  return (
    <div className="stack">
      <Button
        variant="secondary"
        size="compact"
        onClick={() => setPapers([...papers, `Paper ${papers.length + 1}`])}
      >
        Add a paper
      </Button>
      <Stagger as="ul" className="papers">
        {papers.map((paper) => (
          <li key={paper}>{paper}</li>
        ))}
      </Stagger>
    </div>
  )
}
