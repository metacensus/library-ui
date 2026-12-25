import { Button } from '@metacensus/library-ui'
import { PdfPage } from '@metacensus/library-ui/pdf'
import { useState } from 'react'
import { papers } from './papers'
import { sourceOf } from './shared'

/** One page, drawn again from nothing on each press. */
export function PdfLoads() {
  const [round, setRound] = useState(0)
  return (
    <div className="stack">
      <div className="row">
        <Button
          variant="secondary"
          size="compact"
          onClick={() => setRound(round + 1)}
        >
          Load again
        </Button>
      </div>
      <PdfPage
        key={round}
        className="feel-pdf"
        source={sourceOf(papers[0]!)}
        page={1}
      />
    </div>
  )
}
