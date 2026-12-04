import { configurePdf, type PdfAnchor } from '@metacensus/library-ui/pdf'
import type { PdfQuadSelector } from '@metacensus/library-ui/pdf/anchor'
import { useState } from 'react'
import { papers, type Paper } from './papers'

configurePdf({ assets: '/pdf-assets/' })

export const firstPage = (anchor: PdfAnchor) =>
  anchor.target.selector.find(
    (s): s is PdfQuadSelector => s.type === 'PdfQuadSelector',
  )?.quads[0]?.page ?? 1

export const sourceOf = (paper: Paper) => ({
  url: `/papers/${paper.file}`,
  sha256: paper.sha256,
})

export const json = (value: unknown) => JSON.stringify(value, null, 2)

export const skeleton = (paper: Paper, anchor: PdfAnchor) =>
  json({ id: `${paper.id}:new`, label: '', anchor })

/** A page number that takes what is typed, and the page once it is in range. */
export function PageInput({
  value,
  max,
  onChange,
}: {
  value: number
  max: number
  onChange: (page: number) => void
}) {
  const [text, setText] = useState(String(value))
  return (
    <input
      type="number"
      min={1}
      max={max}
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        const page = Number(e.target.value)
        if (Number.isInteger(page) && page >= 1 && page <= max) onChange(page)
      }}
      onBlur={() => setText(String(value))}
    />
  )
}

export function Snippet({ value }: { value: string }) {
  const [copied, setCopied] = useState<string>()
  return (
    <div className="snippet">
      <pre>{value}</pre>
      <button
        type="button"
        onClick={() =>
          navigator.clipboard.writeText(value).then(
            () => setCopied(value),
            () => setCopied(undefined),
          )
        }
      >
        {copied === value ? 'Copied' : 'Copy'}
      </button>
    </div>
  )
}

/** The papers as radios; `onPick` runs with the chosen id. */
export function PaperChoice({
  id,
  onPick,
}: {
  id: string
  onPick: (id: string) => void
}) {
  return (
    <fieldset>
      <legend>Paper</legend>
      {papers.map((p) => (
        <label key={p.id}>
          <input
            type="radio"
            name="paper"
            checked={p.id === id}
            onChange={() => onPick(p.id)}
          />{' '}
          <strong>{p.title}</strong>: {p.form}
        </label>
      ))}
    </fieldset>
  )
}
