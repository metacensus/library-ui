import {
  PdfPage,
  PdfReader,
  configurePdf,
  quadFromRect,
  quadsFromFractions,
  type PdfAnchor,
  type PdfError,
  type PdfMark,
  type PdfPoint,
  type PdfResolution,
} from '@metacensus/library-ui/pdf'
import Ajv2020 from 'ajv/dist/2020.js'
import { useMemo, useState } from 'react'
import schema from '@metacensus/library-ui/pdf/anchor.schema.json'
import { papers, type Paper } from './papers'

configurePdf({ assets: '/pdf-assets/' })

const valid = new Ajv2020().compile(schema)

const LOOKS = ['fill', 'outline', 'dashed', 'underline'] as const
const COLORS = ['crimson', 'darkgreen', 'royalblue', 'darkorange']

type Selector = PdfAnchor['target']['selector'][number]
type Quads = Extract<Selector, { type: 'PdfQuadSelector' }>

const firstPage = (anchor: PdfAnchor) =>
  anchor.target.selector.find((s): s is Quads => s.type === 'PdfQuadSelector')
    ?.quads[0]?.page ?? 1

const sourceOf = (paper: Paper) => ({
  url: `/papers/${paper.file}`,
  sha256: paper.sha256,
})

/** A page number that takes what is typed, and the page once it is in range. */
function PageInput({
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

const json = (value: unknown) => JSON.stringify(value, null, 2)

const skeleton = (paper: Paper, anchor: PdfAnchor) =>
  json({ id: `${paper.id}:new`, label: '', anchor })

function Snippet({ value }: { value: string }) {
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
      <h2>Marks</h2>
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
      <h2>Selection</h2>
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

type Fractions = { x: number; y: number; w: number; h: number }

function Region({ paper }: { paper: Paper }) {
  const [page, setPage] = useState(1)
  const [corner, setCorner] = useState<PdfPoint>()
  const [anchor, setAnchor] = useState<PdfAnchor>()
  const [fractions, setFractions] = useState<Fractions>({
    x: 0.1,
    y: 0.1,
    w: 0.4,
    h: 0.1,
  })
  const make = (quads: { page: number; points: number[] }[]) =>
    setAnchor({
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      type: 'Annotation',
      target: {
        source: { sha256: paper.sha256 },
        selector: [{ type: 'PdfQuadSelector', quads }],
      },
    })
  const mark: PdfMark[] = anchor
    ? [{ id: 'region', label: 'The region', look: 'outline', anchor }]
    : []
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
    <section>
      <h2>Region</h2>
      <p>
        For what a selection cannot reach, a figure or a scan with no text:
        click two corners on the page, or type fractions of it.
      </p>
      <label>
        page{' '}
        <PageInput
          value={page}
          max={paper.pages.length}
          onChange={(n) => {
            setPage(n)
            setCorner(undefined)
          }}
        />
      </label>
      <div className="fractions">
        {(['x', 'y', 'w', 'h'] as const).map(field)}
        <button
          type="button"
          onClick={() =>
            make(
              quadsFromFractions([fractions], paper.pages[page - 1]!).map(
                (points) => ({ page, points }),
              ),
            )
          }
        >
          Mark these fractions
        </button>
      </div>
      <p>{corner ? 'Click the opposite corner.' : 'Click a first corner.'}</p>
      <PdfPage
        source={sourceOf(paper)}
        page={page}
        marks={mark}
        label={`Page ${page}, to mark a region`}
        className="whole"
        onPageClick={(point) => {
          if (!corner || corner.page !== point.page) return setCorner(point)
          make([
            {
              page,
              points: quadFromRect([corner.x, corner.y, point.x, point.y]),
            },
          ])
          setCorner(undefined)
        }}
      />
      {anchor && <Snippet value={skeleton(paper, anchor)} />}
    </section>
  )
}

function Crops({
  paper,
  mark,
  resolution,
}: {
  paper: Paper
  mark?: PdfMark
  resolution?: PdfResolution
}) {
  const [page, setPage] = useState(1)
  const source = sourceOf(paper)
  const anchor =
    resolution?.status === 'orphan'
      ? undefined
      : (resolution?.anchor ?? mark?.anchor)
  return (
    <section>
      <h2>PdfPage</h2>
      <div className="crops">
        <figure>
          <figcaption>
            {anchor
              ? `The crop of ${mark!.id}`
              : mark
                ? `${mark.id} is an orphan: nothing to crop to`
                : 'Pick a mark to see its crop'}
          </figcaption>
          {anchor && (
            <PdfPage
              key={mark!.id}
              source={source}
              page={firstPage(anchor)}
              crop={anchor}
              marks={[{ ...mark!, anchor }]}
              label={`Crop of ${mark!.id}`}
            />
          )}
        </figure>
        <figure>
          <figcaption>
            <label>
              A whole page{' '}
              <PageInput
                value={page}
                max={paper.pages.length}
                onChange={setPage}
              />
            </label>
          </figcaption>
          <PdfPage source={source} page={page} />
        </figure>
      </div>
    </section>
  )
}

export default function PdfSampler() {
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
  const currentMark = marks.find((m) => m.id === current)

  return (
    <div className="pdf-sampler">
      <fieldset>
        <legend>Paper</legend>
        {papers.map((p) => (
          <label key={p.id}>
            <input
              type="radio"
              name="paper"
              checked={p.id === id}
              onChange={() => {
                setId(p.id)
                setCurrent(undefined)
                setResolutions({})
                setSelection(null)
                setError(undefined)
              }}
            />{' '}
            <strong>{p.title}</strong>: {p.form}
          </label>
        ))}
      </fieldset>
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
      <Crops
        key={`crops-${paper.id}`}
        paper={paper}
        mark={currentMark}
        resolution={current ? resolutions[current] : undefined}
      />
      <Region key={paper.id} paper={paper} />
    </div>
  )
}
