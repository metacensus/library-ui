export type Edit = 'same' | 'removed' | 'added'
export type Part = { kind: Edit; text: string }

/** Past this many changed tokens a text reads as rewritten whole. */
const LIMIT = 1000

const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' })

/** Words, punctuation and runs of space, in order. */
export const tokens = (text: string) =>
  Array.from(segmenter.segment(text), ({ segment }) => segment)

export const isWord = (token: string) => /[\p{L}\p{N}]/u.test(token)

/** Myers' O(ND) shortest edit script from `a` to `b`, one edit per token, or
 *  undefined past `LIMIT` edits. */
export function edits(
  a: readonly string[],
  b: readonly string[],
): Edit[] | undefined {
  if (unshared(a, b) + unshared(b, a) > LIMIT) return undefined
  const max = Math.min(a.length + b.length, LIMIT)
  const at = (k: number) => k + max + 1
  const v = new Int32Array(2 * max + 3)
  const trace: Int32Array[] = []
  for (let d = 0; d <= max; d++) {
    trace.push(v.slice())
    for (let k = -d; k <= d; k += 2) {
      const down = k === -d || (k !== d && v[at(k - 1)]! < v[at(k + 1)]!)
      let x = down ? v[at(k + 1)]! : v[at(k - 1)]! + 1
      let y = x - k
      for (; x < a.length && y < b.length && a[x] === b[y]; x++) y++
      v[at(k)] = x
      if (x >= a.length && y >= b.length) return backtrack(trace, x, y, at)
    }
  }
  return undefined
}

/** The tokens of `a` that `b` lacks, each of them an edit whatever the script. */
const unshared = (a: readonly string[], b: readonly string[]) => {
  const held = new Set(b)
  return a.filter((token) => !held.has(token)).length
}

function backtrack(
  trace: Int32Array[],
  x: number,
  y: number,
  at: (k: number) => number,
) {
  const script: Edit[] = []
  for (let d = trace.length - 1; d > 0; d--) {
    const v = trace[d]!
    const k = x - y
    const down = k === -d || (k !== d && v[at(k - 1)]! < v[at(k + 1)]!)
    const px = v[at(down ? k + 1 : k - 1)]!
    const py = px - (down ? k + 1 : k - 1)
    for (; x > px && y > py; x--, y--) script.push('same')
    script.push(down ? 'added' : 'removed')
    ;[x, y] = [px, py]
  }
  for (; x > 0; x--) script.push('same')
  return script.reverse()
}

type Run = { same: string; words: number } | { removed: string; added: string }

/** What only `before` holds, what only `after` holds and what both hold, word
 *  by word. Common ground of one word or none between two changes to more than
 *  space joins them, and past `LIMIT` changed tokens each text is one part. */
export function diffWords(before: string, after: string): Part[] {
  const a = tokens(before)
  const b = tokens(after)
  const script = edits(a, b)
  if (!script) return change({ removed: before, added: after })
  const runs: Run[] = []
  let [i, j] = [0, 0]
  for (const edit of script) {
    let run = runs.at(-1)
    if (edit === 'same') {
      if (!run || !('same' in run)) runs.push((run = { same: '', words: 0 }))
      run.words += Number(isWord(a[i]!))
      run.same += a[i++]
      j++
    } else {
      if (!run || 'same' in run) runs.push((run = { removed: '', added: '' }))
      if (edit === 'removed') run.removed += a[i++]
      else run.added += b[j++]
    }
  }
  const out: Run[] = []
  for (let n = 0; n < runs.length; n++) {
    const [run, last, next] = [runs[n]!, out.at(-1), runs[n + 1]]
    if ('same' in run && run.words <= 1 && wordy(last) && wordy(next)) {
      last.removed += run.same + next.removed
      last.added += run.same + next.added
      n++
    } else out.push(run)
  }
  return out.flatMap<Part>((run) =>
    'same' in run ? [{ kind: 'same', text: run.same }] : change(run),
  )
}

/** Whether `run` is a change to more than space. */
const wordy = (run?: Run): run is { removed: string; added: string } =>
  !!run && !('same' in run) && /\S/.test(run.removed + run.added)

const change = ({ removed, added }: { removed: string; added: string }) => [
  ...(removed ? [{ kind: 'removed' as const, text: removed }] : []),
  ...(added ? [{ kind: 'added' as const, text: added }] : []),
]
