// Sketch 1: one evidence model, presented for three jobs.
import {
  Button,
  Dialog,
  Drawer,
  LoadingState,
  Notice,
  SegmentedControl,
} from '@metacensus/library-ui'
import type { PdfMark } from '@metacensus/library-ui/pdf'
import { Fragment, useEffect, useMemo, useState } from 'react'
import {
  loadEvidence,
  markOf,
  placesOf,
  subjectsAt,
  summary,
  type Evidence,
  type Place,
  type Subject,
} from './model'
import {
  Excerpt,
  MatchBadge,
  Paper,
  PlaceCrop,
  SourceRef,
  useStepper,
} from './parts'

type Variant = 'inline' | 'notes' | 'linked'

const ABOUT: Record<Variant, { title: string; how: string; look: string[] }> = {
  inline: {
    title: 'Reviewing',
    how: 'For doing the review. The review sits beside the paper. Linked words are underlined: hover or focus one to preview its quotes, click to show them in the paper. Several places step with Previous and Next.',
    look: [
      'Is a dotted underline enough to say "this has a source", without shouting?',
      'Does the preview tell you enough that you rarely need to click?',
      'Is stepping through 3 places clear, or should all 3 light up at once?',
      'Is "Also cited by" useful while reviewing, or only when auditing?',
    ],
  },
  notes: {
    title: 'Reading',
    how: 'For reading a finished report. The review reads like a report, with numbered citations. A citation opens a note with each quote and a crop of the page around it; the full paper opens in a drawer only on request.',
    look: [
      'Does the page crop give enough context without the full paper?',
      'Is the full paper in a drawer a good escape hatch, or a detour?',
      'Is this better for readers, and A for reviewers?',
    ],
  },
  linked: {
    title: 'Auditing',
    how: 'For checking a review against its paper. Every place the review uses is faintly marked in the paper. Hover a card and its places light up; click to jump there. Click a mark in the paper to see what it supports: the link runs both ways.',
    look: [
      'Is seeing every mark at once useful, or noise?',
      'Does "this place supports…" from the paper side change how you would review?',
      'Do the cards read well without the inline sentence of A?',
    ],
  },
}

export default function EvidenceSketch() {
  const [evidence, setEvidence] = useState<Evidence>()
  const [variant, setVariant] = useState<Variant>('inline')
  useEffect(() => {
    loadEvidence().then(setEvidence)
  }, [])
  const about = ABOUT[variant]
  return (
    <div className="ev">
      <div className="ev-bar">
        <SegmentedControl
          label="Presenting the evidence for"
          value={variant}
          onChange={setVariant}
          options={[
            { value: 'inline', label: 'Reviewing' },
            { value: 'notes', label: 'Reading' },
            { value: 'linked', label: 'Auditing' },
          ]}
        />
        <p className="note">
          Same paper, same claims, same links: only the presentation changes
          with the job.
        </p>
      </div>
      <div className="ev-about">
        <p>{about.how}</p>
        <details>
          <summary>What to judge</summary>
          <ul>
            {about.look.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </details>
      </div>
      {!evidence ? (
        <LoadingState label="Loading the paper" />
      ) : variant === 'inline' ? (
        <Inline evidence={evidence} />
      ) : variant === 'notes' ? (
        <Notes evidence={evidence} />
      ) : (
        <Linked evidence={evidence} />
      )}
    </div>
  )
}

const claims = (e: Evidence) => e.subjects.filter((s) => s.kind === 'claim')
const values = (e: Evidence) => e.subjects.filter((s) => s.kind === 'value')

/** A claim's sentence, its link words wrapped by `wrap`. */
function ClaimText({
  subject,
  wrap,
}: {
  subject: Subject
  wrap: (words: string) => React.ReactNode
}) {
  const at = subject.linkText ? subject.text.indexOf(subject.linkText) : -1
  if (at < 0) return <>{subject.text}</>
  return (
    <>
      {subject.text.slice(0, at)}
      {wrap(subject.linkText!)}
      {subject.text.slice(at + subject.linkText!.length)}
    </>
  )
}

function PaperHeader({ evidence }: { evidence: Evidence }) {
  const { source } = evidence
  return (
    <p className="ev-paper-head">
      <strong>{source.title}</strong>
      <br />
      {source.authors}, {source.year} · {source.pages} pages ·{' '}
      <code title={source.sha256}>sha256 {source.sha256.slice(0, 8)}…</code>
    </p>
  )
}

// ---------------------------------------------------------------- A

function Inline({ evidence }: { evidence: Evidence }) {
  const [opened, setOpened] = useState<Subject>()
  const [jump, setJump] = useState(0)
  const places = opened ? placesOf(evidence, opened) : []
  const [index, setIndex] = useStepper(places.length, opened?.id)
  const place = places[index]
  const also = place
    ? subjectsAt(evidence, place.id).filter((s) => s.id !== opened?.id)
    : []
  const marks = places
    .map((p) => markOf(p, 'fill'))
    .filter((m): m is PdfMark => !!m)
  const open = (s: Subject) => {
    setOpened(s)
    setJump((n) => n + 1)
  }
  const ref = (s: Subject, words: string) => (
    <SourceRef
      subject={s}
      evidence={evidence}
      onOpen={open}
      active={opened?.id === s.id}
    >
      {words}
    </SourceRef>
  )
  return (
    <div className="ev-split">
      <section className="ev-work" aria-label="Review">
        <h2>Review summary</h2>
        {claims(evidence).map((s) => (
          <p key={s.id}>
            <ClaimText subject={s} wrap={(w) => ref(s, w)} />
          </p>
        ))}
        <h3>Extracted values</h3>
        <table className="ev-values">
          <tbody>
            {values(evidence).map((s) => (
              <tr key={s.id}>
                <th scope="row">{s.text}</th>
                <td>{ref(s, s.value!)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="ev-source" aria-label="Paper">
        <PaperHeader evidence={evidence} />
        <div className="ev-strip" aria-live="polite">
          {!opened ? (
            <p className="note">Click an underlined phrase to show it here.</p>
          ) : (
            <>
              <p>
                <strong>
                  {opened.kind === 'value' ? opened.text : 'Claim'}:
                </strong>{' '}
                {opened.kind === 'value' ? opened.value : opened.text}
              </p>
              {place && (
                <Excerpt place={place} source={evidence.source} compact />
              )}
              {also.length > 0 && (
                <div className="ev-also">
                  <p>
                    <strong>Also cited by:</strong>
                  </p>
                  <ul className="ev-backlinks" role="list">
                    {also.map((s) => (
                      <li key={s.id}>
                        <button
                          type="button"
                          className="ev-backlink"
                          onClick={() => open(s)}
                        >
                          {s.kind === 'claim'
                            ? s.text
                            : `${s.text}: ${s.value}`}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {places.length > 1 && (
                <div className="row">
                  <Button
                    variant="secondary"
                    disabled={index === 0}
                    onClick={() => {
                      setIndex(index - 1)
                      setJump((n) => n + 1)
                    }}
                  >
                    Previous
                  </Button>
                  <span>
                    Place {index + 1} of {places.length}
                  </span>
                  <Button
                    variant="secondary"
                    disabled={index === places.length - 1}
                    onClick={() => {
                      setIndex(index + 1)
                      setJump((n) => n + 1)
                    }}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
        <Paper
          evidence={evidence}
          marks={marks}
          current={place?.anchor ? place.id : undefined}
          target={
            place?.anchor
              ? { mark: place.id }
              : place?.page
                ? { page: place.page }
                : undefined
          }
          jump={jump}
        />
      </section>
    </div>
  )
}

// ---------------------------------------------------------------- B

function Notes({ evidence }: { evidence: Evidence }) {
  const [note, setNote] = useState<Subject>()
  const [reading, setReading] = useState<Place>()
  const [jump, setJump] = useState(0)
  const numbers = useMemo(
    () => new Map(evidence.subjects.map((s, i) => [s.id, i + 1])),
    [evidence],
  )
  const cite = (s: Subject) => (
    <button
      type="button"
      className="ev-cite"
      aria-label={`Citation ${numbers.get(s.id)}: ${summary(placesOf(evidence, s)).words}`}
      onClick={() => setNote(s)}
    >
      [{numbers.get(s.id)}]
    </button>
  )
  return (
    <div className="ev-report">
      <article>
        <h2>Review summary</h2>
        <p>
          {claims(evidence).map((s) => (
            <Fragment key={s.id}>
              {s.text}
              {cite(s)}{' '}
            </Fragment>
          ))}
        </p>
        <h3>Extracted values</h3>
        <table className="ev-values">
          <tbody>
            {values(evidence).map((s) => (
              <tr key={s.id}>
                <th scope="row">{s.text}</th>
                <td>
                  {s.value}
                  {cite(s)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3>Source</h3>
        <ol className="ev-sources">
          <li>
            {evidence.source.authors} ({evidence.source.year}).{' '}
            <em>{evidence.source.title}</em>. Fictional sample.
          </li>
        </ol>
      </article>
      <Dialog
        open={!!note}
        onClose={() => setNote(undefined)}
        title={note ? `Citation ${numbers.get(note.id)}` : ''}
        className="ev-note"
      >
        {note && (
          <>
            <p>
              <strong>{note.kind === 'value' ? note.text : 'Claim'}:</strong>{' '}
              {note.kind === 'value' ? note.value : note.text}
            </p>
            <p className="note">{summary(placesOf(evidence, note)).words}</p>
            {placesOf(evidence, note).map((p) => (
              <div key={p.id} className="ev-note-place">
                <Excerpt place={p} source={evidence.source} />
                <PlaceCrop place={p} evidence={evidence} />
                {p.page && (
                  <Button
                    variant="text"
                    onClick={() => {
                      setReading(p)
                      setJump((n) => n + 1)
                      setNote(undefined)
                    }}
                  >
                    Open the paper here
                  </Button>
                )}
              </div>
            ))}
          </>
        )}
      </Dialog>
      <Drawer
        open={!!reading}
        onClose={() => setReading(undefined)}
        title="The paper"
        className="ev-drawer"
      >
        {reading && (
          <Paper
            evidence={evidence}
            marks={[markOf(reading, 'fill')].filter((m): m is PdfMark => !!m)}
            current={reading.anchor ? reading.id : undefined}
            target={
              reading.anchor
                ? { mark: reading.id }
                : { page: reading.page ?? 1 }
            }
            jump={jump}
          />
        )}
      </Drawer>
    </div>
  )
}

// ---------------------------------------------------------------- C

function Linked({ evidence }: { evidence: Evidence }) {
  const [hovered, setHovered] = useState<string>()
  const [opened, setOpened] = useState<string>()
  const [place, setPlace] = useState<string>()
  const [jump, setJump] = useState(0)
  const lit = hovered ?? opened
  const litPlaces = new Set(
    lit
      ? evidence.subjects.find((s) => s.id === lit)!.links.map((l) => l.place)
      : [],
  )
  const marks = Object.values(evidence.places)
    .map((p) =>
      litPlaces.has(p.id) || p.id === place
        ? markOf(p, 'fill')
        : markOf(p, 'underline', 'var(--mc-grey-mid)'),
    )
    .filter((m): m is PdfMark => !!m)
  const backlinks = place ? subjectsAt(evidence, place) : []
  const openSubject = (s: Subject) => {
    setOpened(s.id)
    const first = placesOf(evidence, s).find((p) => p.anchor || p.page)
    setPlace(first?.anchor ? first.id : undefined)
    setJump((n) => n + 1)
  }
  const openedSubject = evidence.subjects.find((s) => s.id === opened)
  const firstOpened = openedSubject
    ? placesOf(evidence, openedSubject).find((p) => p.anchor || p.page)
    : undefined
  return (
    <div className="ev-split">
      <section className="ev-work" aria-label="Review">
        <h2>Review</h2>
        <ul className="ev-cards" role="list">
          {evidence.subjects.map((s) => {
            const places = placesOf(evidence, s)
            const { words } = summary(places)
            const here = place && s.links.some((l) => l.place === place)
            return (
              <li
                key={s.id}
                className="ev-card"
                data-lit={lit === s.id || undefined}
                data-here={here || undefined}
                onPointerEnter={() => setHovered(s.id)}
                onPointerLeave={() => setHovered(undefined)}
              >
                <button
                  type="button"
                  className="ev-card-button"
                  aria-current={opened === s.id || undefined}
                  onFocus={() => setHovered(s.id)}
                  onBlur={() => setHovered(undefined)}
                  onClick={() => openSubject(s)}
                >
                  <span className="ev-card-kind">
                    {s.kind === 'claim' ? 'Claim' : s.text}
                  </span>
                  <span className="ev-card-text">
                    {s.kind === 'claim' ? s.text : s.value}
                  </span>
                </button>
                <div className="ev-card-foot">
                  {places.map((p) => (
                    <MatchBadge key={p.id} place={p} />
                  ))}
                  <span className="note">{words}</span>
                </div>
              </li>
            )
          })}
        </ul>
      </section>
      <section className="ev-source" aria-label="Paper">
        <PaperHeader evidence={evidence} />
        <div className="ev-strip" aria-live="polite">
          {place ? (
            <>
              <Excerpt
                place={evidence.places[place]!}
                source={evidence.source}
                compact
              />
              <p>
                <strong>This place is cited by:</strong>
              </p>
              <ul className="ev-backlinks" role="list">
                {backlinks.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      className="ev-backlink"
                      onClick={() => setOpened(s.id)}
                      onPointerEnter={() => setHovered(s.id)}
                      onPointerLeave={() => setHovered(undefined)}
                    >
                      {s.kind === 'claim' ? s.text : `${s.text}: ${s.value}`}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : openedSubject && !firstOpened ? (
            <Notice tone="info">
              “{openedSubject.text}” has no place in this paper.
            </Notice>
          ) : openedSubject && firstOpened && !firstOpened.anchor ? (
            <Notice tone="info">
              Only page {firstOpened.page} is known for “{openedSubject.text}”.
            </Notice>
          ) : (
            <p className="note">
              Hover a card to light its places; click a mark in the paper to see
              what cites it.
            </p>
          )}
        </div>
        <Paper
          evidence={evidence}
          marks={marks}
          current={place}
          target={
            place
              ? { mark: place }
              : firstOpened?.page
                ? { page: firstOpened.page }
                : undefined
          }
          jump={jump}
          onMarkActivate={(id) => {
            setPlace(id)
            setOpened(undefined)
          }}
        />
      </section>
    </div>
  )
}
