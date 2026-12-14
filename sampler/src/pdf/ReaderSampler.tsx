import {
  PdfReader,
  pdfPageGeometry,
  quadsFromFractions,
  type PdfAnchor,
  type PdfError,
  type PdfMark,
  type PdfPageGeometry,
  type PdfResolution,
} from '@metacensus/library-ui/pdf'
import Ajv2020 from 'ajv/dist/2020.js'
import { useMemo, useState } from 'react'
import schema from '@metacensus/library-ui/pdf/anchor.schema.json'
import { papers, type Paper } from './papers'
import {
  firstPage,
  json,
  PageInput,
  PaperChoice,
  skeleton,
  Snippet,
  sourceOf,
} from './shared'
import './sampler.css'

const valid = new Ajv2020().compile(schema)

const LOOKS = ['fill', 'outline', 'dashed', 'underline'] as const
const COLORS = ['crimson', 'darkgreen', 'royalblue', 'darkorange']

function MarkList({
  marks,
  resolutions,
  current,
  onPick,
}: {
  marks: PdfMark[]
  resolutions: Record<string, PdfResolution>
  current?: string
  onPick: (id: string) => void
}) {
  const count = (status: string) =>
    Object.values(resolutions).filter((r) => r.status === status).length
  return (
    <section>
      <h4>Marks</h4>
      <p>
        {count('exact')} exact, {count('reanchored')} reanchored,{' '}
        {count('orphan')} orphan, of {marks.length}.
      </p>
      <ul className="marks">
        {marks.map((mark) => {
          const resolution = resolutions[mark.id]
          return (
            <li key={mark.id}>
              <button
                type="button"
                aria-current={mark.id === current || undefined}
                onClick={() => onPick(mark.id)}
              >
                {mark.id}
              </button>{' '}
              {mark.label}: {mark.look}, page{' '}
              {firstPage(resolution?.anchor ?? mark.anchor)},{' '}
              <strong>{resolution?.status ?? 'resolving'}</strong>
              {resolution?.anchor && (
                <details>
                  <summary>The anchor to store</summary>
                  <Snippet value={json(resolution.anchor)} />
                </details>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Selection({
  paper,
  anchor,
}: {
  paper: Paper
  anchor: PdfAnchor | null
}) {
  return (
    <section>
      <h4>Selection</h4>
      {anchor ? (
        <>
          <p>
            {valid(anchor)
              ? 'This anchor validates against anchor.schema.json.'
              : 'This anchor does not validate against anchor.schema.json.'}
          </p>
          <Snippet value={skeleton(paper, anchor)} />
        </>
      ) : (
        <p>Select text in the reader to see the anchor it makes.</p>
      )}
    </section>
  )
}

export default function ReaderSampler() {
  const [id, setId] = useState(papers[0]!.id)
  const paper = papers.find((p) => p.id === id)!
  const [look, setLook] = useState('authored')
  const [color, setColor] = useState('authored')
  const [decorated, setDecorated] = useState(true)
  const [current, setCurrent] = useState<string>()
  const [jump, setJump] = useState(0)
  const [resolutions, setResolutions] = useState<Record<string, PdfResolution>>(
    {},
  )
  const [selection, setSelection] = useState<PdfAnchor | null>(null)
  const [error, setError] = useState<PdfError>()

  const marks = useMemo(
    () =>
      paper.marks.map((mark) => ({
        ...mark,
        look: look === 'authored' ? mark.look : (look as PdfMark['look']),
        color: color === 'authored' ? mark.color : color,
        badge: decorated ? mark.badge : undefined,
        tag: decorated ? mark.tag : undefined,
      })),
    [paper, look, color, decorated],
  )
  const pick = (mark: string) => {
    setCurrent(mark)
    setJump((n) => n + 1)
  }

  return (
    <div className="pdf-sampler">
      <PaperChoice
        id={id}
        onPick={(next) => {
          setId(next)
          setCurrent(undefined)
          setResolutions({})
          setSelection(null)
          setError(undefined)
        }}
      />
      <div className="controls">
        <label>
          Look{' '}
          <select value={look} onChange={(e) => setLook(e.target.value)}>
            <option value="authored">as authored</option>
            {LOOKS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <label>
          Colour{' '}
          <select value={color} onChange={(e) => setColor(e.target.value)}>
            <option value="authored">as authored</option>
            {COLORS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={decorated}
            onChange={(e) => setDecorated(e.target.checked)}
          />{' '}
          Badges and tags
        </label>
      </div>
      {error && (
        <p role="alert">
          {error.kind}: {error.message}
        </p>
      )}
      <div className="columns">
        <PdfReader
          key={paper.id}
          className="reader"
          source={sourceOf(paper)}
          marks={marks}
          current={current}
          target={current ? { mark: current } : undefined}
          jump={jump}
          onMarkActivate={pick}
          onResolve={(all) =>
            setResolutions(Object.fromEntries(all.map((r) => [r.id, r])))
          }
          onSelect={setSelection}
          onError={setError}
        />
        <div className="panels">
          <MarkList
            marks={marks}
            resolutions={resolutions}
            current={current}
            onPick={pick}
          />
          <Selection paper={paper} anchor={selection} />
        </div>
      </div>
    </div>
  )
}

type Fractions = { x: number; y: number; w: number; h: number }

/** A passage given in fractions of its page, as an extractor reports one:
 *  the reader opens at its page, then marks it once that page's geometry is read. */
export function FractionsSampler() {
  const paper = papers.find((p) => p.id === 'single-column')!
  const source = sourceOf(paper)
  const [page, setPage] = useState(3)
  const [fractions, setFractions] = useState<Fractions>({
    x: 0.1,
    y: 0.1,
    w: 0.4,
    h: 0.1,
  })
  const [read, setRead] = useState<{ page: number } & PdfPageGeometry>()
  const [marks, setMarks] = useState<PdfMark[]>([])
  const [jump, setJump] = useState(0)
  const [error, setError] = useState<PdfError>()
  const mark = async () => {
    const geometry = await pdfPageGeometry(source, page).catch(setError)
    if (!geometry) return
    setRead({ page, ...geometry })
    setMarks([
      {
        id: 'passage',
        label: `The passage on page ${page}`,
        look: 'outline',
        anchor: {
          '@context': 'http://www.w3.org/ns/anno.jsonld',
          type: 'Annotation',
          target: {
            source: { sha256: paper.sha256 },
            selector: [
              {
                type: 'PdfQuadSelector',
                quads: quadsFromFractions([fractions], geometry).map(
                  (points) => ({ page, points }),
                ),
              },
            ],
          },
        },
      },
    ])
    setJump((n) => n + 1)
  }
  const field = (key: keyof Fractions) => (
    <label key={key}>
      {key}{' '}
      <input
        type="number"
        min={0}
        max={1}
        step={0.05}
        value={fractions[key]}
        onChange={(e) =>
          setFractions({ ...fractions, [key]: Number(e.target.value) })
        }
      />
    </label>
  )
  return (
    <div className="pdf-sampler">
      <div className="fractions">
        <label>
          page{' '}
          <PageInput value={page} max={paper.pages.length} onChange={setPage} />
        </label>
        {(['x', 'y', 'w', 'h'] as const).map(field)}
        <button type="button" onClick={() => void mark()}>
          Mark these fractions
        </button>
      </div>
      <p aria-live="polite">
        {read &&
          `Page ${read.page}: view [${read.view.join(', ')}], rotate ${read.rotate}`}
      </p>
      {error && (
        <p role="alert">
          {error.kind}: {error.message}
        </p>
      )}
      <PdfReader
        className="reader"
        source={source}
        marks={marks}
        target={marks.length ? { mark: 'passage' } : { page }}
        jump={jump}
        onError={setError}
      />
    </div>
  )
}
