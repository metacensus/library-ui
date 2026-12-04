import {
  PdfReader,
  type PdfAnchor,
  type PdfError,
} from '@metacensus/library-ui/pdf'
import type { Quote } from '@metacensus/library-ui/pdf/anchor'
import type { Miss } from '@metacensus/library-ui/pdf/locate'
import type { Words } from '@metacensus/library-ui/pdf/ocr'
import { useEffect, useState } from 'react'
import { papers } from './papers'
import { firstPage, json, Snippet, sourceOf } from './shared'

/** What `npm run sampler:assets` writes to `/papers/evidence.json`. */
export type Evidence = {
  words: Record<string, Words>
  targets: {
    id: string
    paper: string
    label: string
    sought: Quote | { value: string }
    result: PdfAnchor | Miss
  }[]
}

type Target = Evidence['targets'][number]
type Found = Target & { result: PdfAnchor }

const found = (target: Target): target is Found => !('reason' in target.result)

const LOOKS = { quote: 'fill', number: 'outline', ocr: 'fill' } as const

const soughtText = (sought: Target['sought']) =>
  'exact' in sought ? `“${sought.exact}”` : sought.value

export default function LocatedSampler() {
  const [evidence, setEvidence] = useState<Evidence>()
  const [failed, setFailed] = useState(false)
  const [id, setId] = useState('two-column')
  const [current, setCurrent] = useState<string>()
  const [jump, setJump] = useState(0)
  const [error, setError] = useState<PdfError>()

  useEffect(() => {
    fetch('/papers/evidence.json')
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status))
        return response.json() as Promise<Evidence>
      })
      .then(setEvidence, () => setFailed(true))
  }, [])

  if (failed)
    return (
      <p role="alert">evidence.json is missing: run npm run sampler:assets.</p>
    )
  if (!evidence) return <p>Loading</p>

  const hits = evidence.targets.filter(found)
  const misses = evidence.targets.filter((t) => !found(t))
  const choices = papers.filter((p) => hits.some((t) => t.paper === p.id))
  const paper = choices.find((p) => p.id === id) ?? choices[0]!
  const here = hits.filter((t) => t.paper === paper.id)
  const words = evidence.words[paper.id]
  const pick = (mark: string) => {
    setCurrent(mark)
    setJump((n) => n + 1)
  }

  return (
    <div className="pdf-sampler">
      <fieldset>
        <legend>Paper</legend>
        {choices.map((p) => (
          <label key={p.id}>
            <input
              type="radio"
              name="located-paper"
              checked={p.id === paper.id}
              onChange={() => {
                setId(p.id)
                setCurrent(undefined)
                setError(undefined)
              }}
            />{' '}
            <strong>{p.title}</strong>
          </label>
        ))}
      </fieldset>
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
          marks={here.map((t) => ({
            id: `located:${t.id}`,
            label: t.label,
            look: LOOKS[t.id as keyof typeof LOOKS] ?? 'fill',
            anchor: t.result,
          }))}
          current={current}
          target={current ? { mark: current } : undefined}
          jump={jump}
          onMarkActivate={pick}
          onError={setError}
        />
        <div className="panels">
          <section>
            <h4>Provenance</h4>
            <table className="provenance">
              <thead>
                <tr>
                  <th>Mark</th>
                  <th>Producer</th>
                  <th>Method</th>
                  <th>Tool</th>
                  <th>Time</th>
                  <th>Confidence</th>
                </tr>
              </thead>
              <tbody>
                {here.map((t) => {
                  const body = t.result.body
                  return (
                    <tr key={t.id}>
                      <td>
                        <button
                          type="button"
                          aria-current={
                            current === `located:${t.id}` || undefined
                          }
                          onClick={() => pick(`located:${t.id}`)}
                        >
                          {t.label}
                        </button>{' '}
                        page {firstPage(t.result)}
                        <details>
                          <summary>The anchor</summary>
                          <Snippet value={json(t.result)} />
                        </details>
                      </td>
                      <td>{body?.producer}</td>
                      <td>{body?.method}</td>
                      <td>{body?.tool}</td>
                      <td>{body?.time}</td>
                      <td>{body?.confidence}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>
          {words && (
            <details>
              <summary>The words OCR read</summary>
              <p>{words.tool}</p>
              {Object.entries(words.pages).map(([page, { text }]) => (
                <section key={page}>
                  <h5>Page {page}</h5>
                  <pre>{text}</pre>
                </section>
              ))}
            </details>
          )}
          <section>
            <h4>Not found</h4>
            <ul className="misses">
              {misses.map((t) => {
                const miss = t.result as Miss
                return (
                  <li key={t.id}>
                    {papers.find((p) => p.id === t.paper)?.title}:{' '}
                    {soughtText(t.sought)}, <strong>{miss.reason}</strong>
                    {miss.reason === 'no-text' &&
                      `, on page ${miss.pages.join(', ')}`}
                  </li>
                )
              })}
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}
