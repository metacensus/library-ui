import { configurePdf, type PdfAnchor } from '@metacensus/library-ui/pdf'
import type {
  PdfQuadSelector,
  TextQuoteSelector,
} from '@metacensus/library-ui/pdf/anchor'
import { useState } from 'react'
import { papers, type Paper } from './papers'

configurePdf({ assets: '/pdf-assets/' })

/** The page a passage starts on, else 1, and its words, else ''. */
export function passageOf({ target: { selector } }: PdfAnchor) {
  return {
    page:
      selector.find((s): s is PdfQuadSelector => s.type === 'PdfQuadSelector')
        ?.quads[0]?.page ?? 1,
    words:
      selector.find(
        (s): s is TextQuoteSelector => s.type === 'TextQuoteSelector',
      )?.exact ?? '',
  }
}

export const firstPage = (anchor: PdfAnchor) => passageOf(anchor).page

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

/** A rectangle in fractions of its page, as `quadsFromFractions` takes it. */
export type Fractions = { x: number; y: number; w: number; h: number }

/** A number field per fraction, 0 to 1. */
export function FractionFields({
  value,
  onChange,
}: {
  value: Fractions
  onChange: (value: Fractions) => void
}) {
  return (['x', 'y', 'w', 'h'] as const).map((key) => (
    <label key={key}>
      {key}{' '}
      <input
        type="number"
        min={0}
        max={1}
        step={0.05}
        value={value[key]}
        onChange={(e) => onChange({ ...value, [key]: Number(e.target.value) })}
      />
    </label>
  ))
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
