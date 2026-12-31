/** A warning a fixed rule puts on an analysis finding. */
export type AnalysisCaution = 'FewerThanFiveStudies' | 'HeterogeneityUnreliable'

/** The pool size below which a pooled estimate, and every heterogeneity of its
 *  analysis, carries a caution. */
const FEW_STUDIES = 5

/** The parts of a finding its cautions read; the contract's AnalysisFinding
 *  satisfies it. */
interface CautionedFinding {
  pooledEstimate?: { rows: readonly unknown[] }
  heterogeneity?: unknown
}

const few = (finding: CautionedFinding): boolean =>
  finding.pooledEstimate !== undefined &&
  finding.pooledEstimate.rows.length < FEW_STUDIES

/** Each of an analysis's findings' cautions, in the findings' order:
 *  FewerThanFiveStudies on a pooled estimate of fewer than five rows, and
 *  HeterogeneityUnreliable on a heterogeneity finding of an analysis holding
 *  such a pooled estimate. */
export function findingCautions(
  findings: readonly CautionedFinding[],
): AnalysisCaution[][] {
  const anyFew = findings.some(few)
  return findings.map((finding) => [
    ...(few(finding) ? (['FewerThanFiveStudies'] as const) : []),
    ...(finding.heterogeneity !== undefined && anyFew
      ? (['HeterogeneityUnreliable'] as const)
      : []),
  ])
}

/** One part of a spec's content, as the contract's AnalysisSpec.Part names it. */
export type AnalysisSpecPart =
  | 'Question'
  | 'Run'
  | 'Outcome'
  | 'Exposure'
  | 'Comparator'
  | 'Measure'
  | 'Derived'
  | 'Filter'
  | 'Variant'
  | 'Study'
  | 'Overlap'
  | 'Exclusion'
  | 'Step'
  | 'Sandbox'
  | 'Counts'
  | 'Tally'

/** One part of the content a revision added, removed or changed. `key` is a
 *  filter's `field`, a variant's `name`, a study's or exclusion's `paperId`, an
 *  overlap's `droppedPaperId` or a step's `step`; empty for a part the spec
 *  holds once. */
export interface AnalysisSpecChange {
  part: AnalysisSpecPart
  key: string
  kind: 'Added' | 'Removed' | 'Changed'
}

/** The content of a spec revision its changes read; the contract's
 *  AnalysisSpec satisfies it, and so does a draft that leaves parts out. */
interface SpecContent {
  question?: string
  selection?: {
    runId?: string
    schemaVersion?: string
    outcome?: unknown
    exposure?: unknown
    comparator?: unknown
    measure?: string
    includeDerived?: boolean
    filters?: readonly { field: string }[]
    counts?: unknown
    tally?: string
  }
  comparability?: {
    variants?: readonly { name: string }[]
    studies?: readonly { paperId: string }[]
    overlaps?: readonly { droppedPaperId: string }[]
    exclusions?: readonly { paperId: string }[]
  }
  plan?: readonly { step: string }[]
  sandbox?: string
}

// Two revisions compare as the wire writes them, which writes every scalar,
// enum and list and leaves out an absent message: a scalar or list left out
// equals its zero value, an enum left out equals Unspecified, and a message
// left out differs from an empty one.
const zero = (v: unknown): boolean =>
  v === undefined ||
  v === '' ||
  v === 0 ||
  v === false ||
  (Array.isArray(v) && v.length === 0)

// The enum fields a spec's content holds: AnalysisSelection.measure,
// AnalysisFilter.operator, Provenance.act and AnalysisSpec.sandbox.
const ENUMS: ReadonlySet<string> = new Set([
  'measure',
  'operator',
  'act',
  'sandbox',
])

const filled = (field: string, v: unknown): unknown =>
  v === undefined && ENUMS.has(field) ? 'Unspecified' : v

const equal = (a: unknown, b: unknown): boolean => {
  if (zero(a) && zero(b)) return true
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((v, i) => equal(v, b[i]))
  if (
    typeof a === 'object' &&
    typeof b === 'object' &&
    a !== null &&
    b !== null &&
    !Array.isArray(a) &&
    !Array.isArray(b)
  ) {
    const x = a as Record<string, unknown>
    const y = b as Record<string, unknown>
    return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) =>
      equal(filled(k, x[k]), filled(k, y[k])),
    )
  }
  return a === b
}

const single = (
  part: AnalysisSpecPart,
  was: unknown,
  now: unknown,
): AnalysisSpecChange[] =>
  equal(was, now) ? [] : [{ part, key: '', kind: 'Changed' }]

// Once per key: a key held twice is compared by its last entry in `was` and its
// first in `now`; `now`'s keys in their order, then `was`'s removed ones in theirs.
function keyed<T>(
  part: AnalysisSpecPart,
  key: (item: T) => string,
  was: readonly T[] = [],
  now: readonly T[] = [],
): AnalysisSpecChange[] {
  const held = new Map(was.map((item) => [key(item), item]))
  const kept = new Set<string>()
  const out: AnalysisSpecChange[] = []
  for (const item of now) {
    const k = key(item)
    if (kept.has(k)) continue
    kept.add(k)
    if (!held.has(k)) out.push({ part, key: k, kind: 'Added' })
    else if (!equal(held.get(k), item))
      out.push({ part, key: k, kind: 'Changed' })
  }
  for (const item of was) {
    const k = key(item)
    if (kept.has(k)) continue
    kept.add(k)
    out.push({ part, key: k, kind: 'Removed' })
  }
  return out
}

/** What a spec revision changed from the one before it, part by part in the
 *  order AnalysisSpec.Part lists them, then by key; none for revision 1, whose
 *  `was` is undefined. A part the spec holds once is only ever Changed. */
export function specChanges(
  was: SpecContent | undefined,
  now: SpecContent,
): AnalysisSpecChange[] {
  if (was === undefined) return []
  const [ws, ns] = [was.selection, now.selection]
  const [wc, nc] = [was.comparability, now.comparability]
  return [
    ...single('Question', was.question, now.question),
    ...single(
      'Run',
      [ws?.runId, ws?.schemaVersion],
      [ns?.runId, ns?.schemaVersion],
    ),
    ...single('Outcome', ws?.outcome, ns?.outcome),
    ...single('Exposure', ws?.exposure, ns?.exposure),
    ...single('Comparator', ws?.comparator, ns?.comparator),
    ...single(
      'Measure',
      filled('measure', ws?.measure),
      filled('measure', ns?.measure),
    ),
    ...single('Derived', ws?.includeDerived, ns?.includeDerived),
    ...keyed('Filter', (f) => f.field, ws?.filters, ns?.filters),
    ...keyed('Variant', (v) => v.name, wc?.variants, nc?.variants),
    ...keyed('Study', (s) => s.paperId, wc?.studies, nc?.studies),
    ...keyed('Overlap', (o) => o.droppedPaperId, wc?.overlaps, nc?.overlaps),
    ...keyed('Exclusion', (e) => e.paperId, wc?.exclusions, nc?.exclusions),
    ...keyed('Step', (s) => s.step, was.plan, now.plan),
    ...single(
      'Sandbox',
      filled('sandbox', was.sandbox),
      filled('sandbox', now.sandbox),
    ),
    ...single('Counts', ws?.counts, ns?.counts),
    ...single('Tally', ws?.tally, ns?.tally),
  ]
}
