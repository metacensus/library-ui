import {
  PdfPage,
  quadFromRect,
  quadsFromFractions,
  type PdfAnchor,
  type PdfPoint,
} from '@metacensus/library-ui/pdf'
import { useState } from 'react'
import { papers, type Paper } from './papers'
import {
  firstPage,
  PageInput,
  PaperChoice,
  skeleton,
  Snippet,
  sourceOf,
} from './shared'
import './sampler.css'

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
  const mark = anchor
    ? [{ id: 'region', label: 'The region', look: 'outline' as const, anchor }]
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
      <h4>Region</h4>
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

function Crops({ paper }: { paper: Paper }) {
  const [page, setPage] = useState(1)
  const [markId, setMarkId] = useState(paper.marks[0]?.id)
  const mark = paper.marks.find((m) => m.id === markId)
  const source = sourceOf(paper)
  return (
    <section>
      <h4>Crop and whole page</h4>
      <div className="crops">
        <figure>
          <figcaption>
            <label>
              Crop to{' '}
              <select
                value={markId}
                onChange={(e) => setMarkId(e.target.value)}
              >
                {paper.marks.map((m) => (
                  <option key={m.id}>{m.id}</option>
                ))}
              </select>
            </label>
          </figcaption>
          {mark && (
            <PdfPage
              key={mark.id}
              source={source}
              page={firstPage(mark.anchor)}
              crop={mark.anchor}
              marks={[mark]}
              label={`Crop of ${mark.id}`}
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

export default function PageSampler() {
  const [id, setId] = useState(papers[0]!.id)
  const paper = papers.find((p) => p.id === id)!
  return (
    <div className="pdf-sampler">
      <PaperChoice id={id} onPick={setId} />
      <Crops key={`crops-${paper.id}`} paper={paper} />
      <Region key={paper.id} paper={paper} />
    </div>
  )
}
