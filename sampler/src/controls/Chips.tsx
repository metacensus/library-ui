import { useState } from 'react'
import { Button, Chip } from '@metacensus/library-ui'

const TERMS = ['warfarin', 'apixaban', 'rivaroxaban', 'dabigatran']

/** Selected terms, each removable, and one button that clears the row. */
export function Removable() {
  const [terms, setTerms] = useState(TERMS)
  return (
    <div style={{ display: 'grid', gap: '0.75rem', justifyItems: 'start' }}>
      <div
        role="group"
        aria-label="Selected terms"
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}
      >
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
      </div>
      <Button variant="secondary" size="compact" onClick={() => setTerms([])}>
        Clear all
      </Button>
    </div>
  )
}
