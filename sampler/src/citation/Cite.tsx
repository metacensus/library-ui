import { useState } from 'react'
import {
  CiteThisPage,
  Field,
  Label,
  Select,
  formatBibtex,
  formatCitationText,
  formatRis,
  type Citation,
} from '@metacensus/library-ui'

const base: Citation = {
  title: 'A sample page about evidence',
  authors: ['Doe, Jane', 'Roe, Richard', 'Poe, Edgar'],
  date: '2026-11-10',
  publisher: 'MetaCensus',
  url: 'https://example.org/a-page',
}

const PRESETS: Record<string, Citation> = {
  full: base,
  'a year-only date': { ...base, date: '2026' },
  'a year and month': { ...base, date: '2026-11' },
  'no authors': { ...base, authors: [] },
  'an empty url (renders nothing)': { ...base, url: '' },
}

const asFile = (text: string) =>
  `data:text/plain;charset=utf-8,${encodeURIComponent(text)}`

export default function Cite() {
  const [name, setName] = useState('full')
  const citation = PRESETS[name]!
  return (
    <div>
      <Field>
        <Label>Citation</Label>
        <Select value={name} onChange={(e) => setName(e.target.value)}>
          {Object.keys(PRESETS).map((key) => (
            <option key={key}>{key}</option>
          ))}
        </Select>
      </Field>
      <p className="note">
        The round button at the bottom-right corner is the live component.
      </p>
      <CiteThisPage
        citation={citation}
        risHref={asFile(formatRis(citation))}
        bibHref={asFile(formatBibtex(citation))}
      />
      <h3>formatCitationText</h3>
      <pre className="sampler">{formatCitationText(citation)}</pre>
      <h3>formatRis</h3>
      <pre className="sampler">{formatRis(citation)}</pre>
      <h3>formatBibtex</h3>
      <pre className="sampler">{formatBibtex(citation)}</pre>
    </div>
  )
}
