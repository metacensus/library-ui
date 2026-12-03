// The proposed TextDiff, ListDiff and DiffLegend, sketched. The field-by-field
// Compare is laid out in CompareSketch. Proposal only.

type Segment = { kind: 'same' | 'del' | 'ins'; text: string }

/** Words, each with the spaces after it, so a changed run reads as one. */
const words = (s: string) => s.match(/\S+\s*/g) ?? []

/** A word-level diff by longest common subsequence: fine for a note. */
export function diffWords(before: string, after: string): Segment[] {
  const a = words(before)
  const b = words(after)
  const n = a.length
  const m = b.length
  const lcs = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0),
  )
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      lcs[i]![j] =
        a[i] === b[j]
          ? lcs[i + 1]![j + 1]! + 1
          : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!)
  const out: Segment[] = []
  const push = (kind: Segment['kind'], text: string) => {
    const last = out.at(-1)
    if (last?.kind === kind) last.text += text
    else out.push({ kind, text })
  }
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push('same', a[i]!)
      i++
      j++
    } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) push('del', a[i++]!)
    else push('ins', b[j++]!)
  }
  while (i < n) push('del', a[i++]!)
  while (j < m) push('ins', b[j++]!)
  return out
}

/** A removed run: struck through, tinted, and named for screen readers. */
export const Del = ({ children }: { children: string }) => (
  <del className="cp-del">
    <span className="cp-hidden">removed: </span>
    {children}
  </del>
)

/** An added run: underlined, tinted, and named for screen readers. */
export const Ins = ({ children }: { children: string }) => (
  <ins className="cp-ins">
    <span className="cp-hidden">added: </span>
    {children}
  </ins>
)

/**
 * One text against another, word by word. `before` shows only what was
 * removed, `after` only what was added, `unified` both in one line.
 */
export function TextDiff({
  before,
  after,
  show,
}: {
  before: string
  after: string
  show: 'before' | 'after' | 'unified'
}) {
  const segments = diffWords(before, after)
  return (
    <p className="cp-text">
      {segments.map((s, i) =>
        s.kind === 'same' ? (
          <span key={i}>{s.text}</span>
        ) : s.kind === 'del' ? (
          show !== 'after' && <Del key={i}>{s.text}</Del>
        ) : (
          show !== 'before' && <Ins key={i}>{s.text}</Ins>
        ),
      )}
    </p>
  )
}

/** Two lists of items, the items only one side has marked. */
export function ListDiff({
  before,
  after,
  show,
}: {
  before: string[]
  after: string[]
  show: 'before' | 'after' | 'unified'
}) {
  const items: Segment[] = [
    ...before.map((t) => ({
      kind: after.includes(t) ? ('same' as const) : ('del' as const),
      text: t,
    })),
    ...after
      .filter((t) => !before.includes(t))
      .map((t) => ({ kind: 'ins' as const, text: t })),
  ].filter(
    (s) =>
      !(s.kind === 'del' && show === 'after') &&
      !(s.kind === 'ins' && show === 'before'),
  )
  return (
    <ul className="cp-list">
      {items.map((s) => (
        <li key={s.kind + s.text} data-kind={s.kind}>
          <span className="cp-list-mark" aria-hidden>
            {s.kind === 'del' ? '−' : s.kind === 'ins' ? '+' : ''}
          </span>
          {s.kind === 'same' ? (
            s.text
          ) : s.kind === 'del' ? (
            <Del>{s.text}</Del>
          ) : (
            <Ins>{s.text}</Ins>
          )}
        </li>
      ))}
    </ul>
  )
}

/** What the marks mean, once per comparison. */
export function DiffLegend({
  before,
  after,
}: {
  before: string
  after: string
}) {
  return (
    <p className="cp-legend">
      <Del>struck through</Del> only in {before} · <Ins>underlined</Ins> only in{' '}
      {after}
    </p>
  )
}
